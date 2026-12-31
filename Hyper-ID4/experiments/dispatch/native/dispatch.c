#include "dispatch.h"
#include <stdlib.h>

typedef struct {
    uint64_t maybe, always;
} Gate;

typedef struct {
    uint8_t op[256];
    Gate gate[256];
    Id4Watch watch[64];
    uint64_t source[64], used, live, snapshot;
} Program;

struct Dispatch {
    DispatchStats state;
    DispatchPolicy policy;
    Program *code;
    Device *device;
    Wire *wire;
    Id4Port *ports;
    Fabric *fabric;
    bool publisher;
};

static bool compatible(const Id4Watch *w, unsigned pc) {
    return !((w->value.pc ^ pc)&w->mask.pc);
}

static bool feasible(const Id4Watch *w, unsigned ins) {
    unsigned kind = ins>>4, x = ins&15;
    unsigned m = w->mask.regs, r = w->value.regs;
    if (kind == 9 && ((r^x)&m&15)) return false;
    if (kind == 10) {
        unsigned a = (x>>2)*4, b = (x&3)*4;
        if (((r>>a)^(r>>b))&(m>>a)&(m>>b)&15) return false;
    }
    if (kind == 11 || kind == 12) {
        unsigned y = w->value.ram>>(4*x), mask = w->mask.ram>>(4*x);
        if ((r^y)&m&mask&15) return false;
    }
    if ((kind >= 1 && kind <= 8) || kind == 11) {
        unsigned d = kind == 11 ? 0 : 4*(x>>2);
        unsigned known = w->value.flags & w->mask.flags;
        if (known&1) {
            if ((known&4) || ((r&m)>>d&15)) return false;
        }
        if ((w->mask.flags&1) && !(known&1) &&
            ((m>>d)&15)==15 && !((r>>d)&15)) return false;
        if ((w->mask.flags&4) && ((m>>d)&8) &&
            !!(known&4) != !!((r>>d)&8)) return false;
    }
    return true;
}

static int gate(const Id4Watch *w, unsigned ins, unsigned pc) {
    if (((w->op_value^ins)&w->op_mask) || !feasible(w,ins)) return 0;
    unsigned kind = ins>>4;
    bool taken = compatible(w,(pc+((ins&15)^8)-8)&255);
    bool fall = compatible(w,(pc+1)&255);
    if (kind == 13 || kind == 14) {
        unsigned flag = 1u<<(kind-13);
        if (w->mask.flags&flag) {
            if (w->value.flags&flag) fall = false;
            else taken = false;
        }
    } else if (kind == 15) fall = taken;
    else taken = fall;
    if (!(taken || fall)) return 0;
    if (w->mask.ram || w->mask.regs || w->mask.flags || !taken || !fall) return 1;
    return 2;
}

static void lower(Dispatch *p, size_t i, const Device *d, const Id4Rom *rom) {
    Program *u = p->code+i;
    Device *dst = p->device+i;
    memcpy(u->op,rom->bytes,sizeof u->op);
    dst->watch = u->watch;
    p->state.watches += d->count;
    for (size_t j = 0; j < d->count; ++j) {
        uint64_t old = UINT64_C(1)<<j;
        if (!((d->publish|u->used)&old)) continue;
        uint64_t bit = UINT64_C(1)<<dst->count;
        const Id4Watch *w = d->watch+j;
        bool live = false;
        for (unsigned pc = 0; pc < 256; ++pc) {
            int possible = gate(w,u->op[pc],pc);
            if (!possible) continue;
            if (possible == 2) u->gate[pc].always |= bit;
            else u->gate[pc].maybe |= bit;
            live = true;
            ++p->state.candidates;
        }
        if (!live) continue;
        if (d->publish&old) dst->publish |= bit;
        u->source[dst->count] = old;
        u->live |= old;
        u->watch[dst->count++] = *w;
        ++p->state.live_watches;
    }
    p->publisher |= dst->publish != 0;
}

static bool valid(const Wire *w, size_t n) {
    if (w->source >= n || w->target >= n || w->digit >= 16 ||
        !w->trigger || (unsigned)w->mode > WRITE_SET) return false;
    switch (w->field) {
        case SOURCE_FLAGS: return !w->index;
        case SOURCE_PC: return w->index < 2;
        case SOURCE_REG: return w->index < 4;
        case SOURCE_RAM: return w->index < 16;
    }
    return false;
}

void dispatch_free(Dispatch *p) {
    if (!p) return;
    fabric_free(p->fabric);
    if (p->device) for (size_t i = 0; i < p->state.devices; ++i) engine_free(p->device[i].engine);
    free(p->ports);
    free(p->wire);
    free(p->code);
    free(p->device);
    free(p);
}

DispatchStats dispatch_stats(const Dispatch *p) {
    return p ? p->state : (DispatchStats){0};
}

Dispatch *dispatch_compile(const Id4Rom *roms, const Device *d, size_t n,
                           const Wire *w, size_t m, DispatchPolicy policy) {
    if (!roms || !d || !n || (m && !w) || (unsigned)policy > DISPATCH_SPARSE ||
        n > SIZE_MAX/sizeof(Program) || n > SIZE_MAX/(256*64) || m > SIZE_MAX/sizeof(Wire)) return NULL;
    for (size_t j = 0; j < m; ++j) if (!valid(w+j,n)) return NULL;
    for (size_t i = 0; i < n; ++i) {
        if (d[i].count > 64 || (d[i].count && !d[i].watch)) return NULL;
        for (size_t j = 0; j < d[i].count; ++j) if (d[i].watch[j].mask.flags > 15) return NULL;
    }
    Dispatch *p = calloc(1,sizeof *p);
    if (!p) return NULL;
    p->policy = policy;
    p->state = (DispatchStats){.devices=n,.links=m,.dense_cost=256,.sparse_cost=256};
    p->device = calloc(n,sizeof(Device));
    p->code = calloc(n,sizeof(Program));
    p->ports = malloc(n*sizeof(Id4Port));
    p->wire = m ? malloc(m*sizeof(Wire)) : NULL;
    if (!p->device || !p->code || !p->ports || (m && !p->wire)) goto fail;
    for (size_t j = 0; j < m; ++j) p->code[w[j].source].used |= w[j].trigger;
    for (size_t i = 0; i < n; ++i) {
        lower(p,i,d+i,roms+i);
        p->device[i].engine = engine_new(roms+i,ENGINE_AUTO);
        if (!p->device[i].engine) goto fail;
    }
    const WriteMode phases[] = {WRITE_SET,WRITE_XOR,WRITE_ADD};
    for (unsigned k = 0; k < 3; ++k) for (size_t j = 0; j < m; ++j) {
        Wire item = w[j];
        if (item.mode != phases[k]) continue;
        Program *u = p->code+item.source;
        if (!(u->live&item.trigger)) continue;
        uint64_t mask = 0;
        for (size_t i = 0; i < p->device[item.source].count; ++i)
            if (u->source[i]&item.trigger) mask |= UINT64_C(1)<<i;
        item.trigger = mask;
        p->wire[p->state.live_links++] = item;
    }
    p->fabric = fabric_new(p->device,n,p->wire,p->state.live_links,FABRIC_ADAPT);
    if (!p->fabric) goto fail;
    p->state.groups = fabric_groups(p->fabric);
    return p;
fail:
    dispatch_free(p);
    return NULL;
}

static void add(uint64_t *x, uint64_t y, bool *overflow) {
    if (UINT64_MAX-*x < y) {
        *overflow = true;
        *x = UINT64_MAX;
    } else *x += y;
}

static uint8_t payload(const Wire *w, const Dispatch *p) {
    Id4State s = p->ports[w->source].state;
    int val;
    switch (w->field) {
        case SOURCE_REG: val = id4_get_reg(s,w->index); break;
        case SOURCE_FLAGS: val = s.flags; break;
        case SOURCE_PC: val = (s.pc>>(4*w->index))&15; break;
        default: val = (p->code[w->source].snapshot>>(w->index*4))&15; break;
    }
    return (unsigned)(val*w->scale+w->bias)&15;
}

static uint64_t deliver(Dispatch *p) {
    uint64_t count = 0;
    for (size_t j = 0; j < p->state.live_links; ++j) {
        const Wire *w = p->wire+j;
        if (!(p->ports[w->source].hits&w->trigger)) continue;
        Id4State *s = &p->ports[w->target].state;
        uint8_t val = payload(w,p);
        if (w->mode == WRITE_ADD) val += id4_get_ram(*s,w->digit);
        if (w->mode == WRITE_XOR) val ^= id4_get_ram(*s,w->digit);
        s->ram = id4_set_ram(s->ram,w->digit,val);
        ++count;
    }
    return count;
}

static uint64_t observe(const Program *u, Gate g, Id4State s) {
    uint64_t hits = g.always;
    while (g.maybe) {
        const Id4Watch *w = u->watch+__builtin_ctzll(g.maybe);
        if (!(((s.ram^w->value.ram)&w->mask.ram) | ((s.regs^w->value.regs)&w->mask.regs) |
              ((s.pc^w->value.pc)&w->mask.pc) | ((s.flags^w->value.flags)&w->mask.flags)))
            hits |= g.maybe&-g.maybe;
        g.maybe &= g.maybe-1;
    }
    return hits;
}

static Receipt dense(Dispatch *p, uint64_t limit) {
    size_t n = p->state.devices;
    Receipt r = {0};
    while (r.elapsed < limit && !r.signals) {
        uint64_t active = 0;
        for (size_t i = 0; i < n; ++i) {
            Id4Port *port = p->ports+i;
            Program *u = p->code+i;
            unsigned pc = port->state.pc;
            Id4State s = id4_step(port->state,u->op[pc]);
            uint64_t hits = observe(u,u->gate[pc],s);
            port->state = s;
            port->hits = hits;
            if (hits) {
                active |= hits;
                u->snapshot = s.ram;
                r.signals += !!(hits & p->device[i].publish);
            }
        }
        if (active) add(&r.routed,deliver(p),&r.saturated);
        ++r.elapsed;
    }
    for (size_t i = 0; i < n; ++i) p->ports[i].hits &= p->device[i].publish;
    if (r.elapsed > UINT64_MAX/n) {
        r.saturated = true;
        r.scalar = UINT64_MAX;
    } else r.scalar = r.elapsed*n;
    return r;
}

static uint64_t clamp_cost(double amount) {
    return amount >= 65535 ? 65535 : 1+(uint64_t)amount;
}

static void learn(DispatchStats *s, const Receipt *r, DispatchPolicy mode) {
    if (!r->elapsed) return;
    if (s->last && s->last != mode) add(&s->switches,1,&s->saturated);
    s->last = mode;
    double unit = (double)r->elapsed*s->devices;
    if (mode == DISPATCH_DENSE) {
        add(&s->dense_spans,1,&s->saturated);
        add(&s->dense_ticks,r->elapsed,&s->saturated);
        uint64_t cost = clamp_cost(256.0+128.0*r->routed/unit);
        s->dense_cost = (s->dense_cost+cost)/2;
    } else {
        add(&s->sparse_spans,1,&s->saturated);
        add(&s->sparse_ticks,r->elapsed,&s->saturated);
        uint64_t cost = clamp_cost((192.0*r->native+384.0*r->scalar+3072.0*r->queries+
                                    1024.0*r->replays)/unit);
        s->sparse_cost = (s->sparse_cost+cost)/2;
    }
}

static uint64_t prefix(const Dispatch *p, uint64_t limit, uint64_t window) {
    const DispatchStats *s = &p->state;
    if (p->policy == DISPATCH_DENSE) return limit;
    if (p->policy == DISPATCH_SPARSE) return 0;
    uint64_t cutoff = 48+96*s->sparse_cost/s->dense_cost;
    if (cutoff > 1024) cutoff = 1024;
    if (window <= cutoff || limit <= cutoff) return limit;
    if (!p->publisher || (s->prediction >= cutoff && s->sparse_cost <= s->dense_cost)) return 0;
    return cutoff;
}

bool dispatch_run(Dispatch *p, Id4Port *ports, size_t n, uint64_t limit, uint64_t window, Receipt *out) {
    if (!p || !ports || !out || n != p->state.devices || !window) return false;
    for (size_t i = 0; i < n; ++i) {
        if (ports[i].state.flags >= 16) return false;
        p->ports[i] = (Id4Port){.state=ports[i].state};
    }
    DispatchStats s = p->state;
    uint64_t first = prefix(p,limit,window);
    Receipt r = {0};
    if (first) {
        r = dense(p,first);
        learn(&s,&r,DISPATCH_DENSE);
    }
    if (!r.signals && r.elapsed < limit) {
        Receipt q;
        if (!fabric_run(p->fabric,p->ports,n,limit-r.elapsed,window,&q)) return false;
        learn(&s,&q,DISPATCH_SPARSE);
        r.elapsed += q.elapsed;
        r.saturated |= q.saturated;
        add(&r.routed,q.routed,&r.saturated);
        add(&r.scalar,q.scalar,&r.saturated);
        r.signals = q.signals;
        r.queries = q.queries;
        r.replays = q.replays;
        r.certified = q.certified;
        r.folded = q.folded;
        r.native = q.native;
    }
    if (r.elapsed) {
        uint64_t t = r.elapsed < (1u<<20) ? r.elapsed : (1u<<20);
        if (r.signals) s.prediction = (s.prediction+3*t)/4;
        else if (t > s.prediction) s.prediction = t;
    }
    add(&s.requests,1,&s.saturated);
    p->state = s;
    for (size_t i = 0; i < n; ++i) {
        Id4Port v = p->ports[i];
        uint64_t hits = 0;
        while (v.hits) {
            hits |= p->code[i].source[__builtin_ctzll(v.hits)];
            v.hits &= v.hits-1;
        }
        ports[i] = (Id4Port){v.state,hits};
    }
    *out = r;
    return true;
}
