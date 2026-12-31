#include "fabric.h"
#include <stdlib.h>

typedef struct {
    size_t parent, weight, group;
    Id4State mark, prior;
    Id4Port current, trial;
    uint64_t duration;
} Lane;

typedef struct {
    size_t first, count, start, size;
    uint64_t dt, routed, folded;
    bool overflow;
} Region;

struct Fabric {
    Device *devices;
    Wire *wires;
    Lane *lanes;
    Region *regions;
    size_t *leaf, *edge;
    size_t count, links, groups;
    Strategy strategy;
    Receipt work;
};

static size_t find(Lane *lanes, size_t i) {
    while (lanes[i].parent != i) {
        lanes[i].parent = lanes[lanes[i].parent].parent;
        i = lanes[i].parent;
    }
    return i;
}

static void join(Lane *lanes, size_t a, size_t b) {
    a = find(lanes,a);
    b = find(lanes,b);
    if (a == b) return;
    if (lanes[a].weight < lanes[b].weight) {
        size_t x = a;
        a = b;
        b = x;
    }
    lanes[b].parent = a;
    lanes[a].weight += lanes[b].weight;
}

static bool valid_wire(const Wire *w, size_t n) {
    if (w->source >= n || w->target >= n || !w->trigger || w->digit >= 16 ||
        (unsigned)w->mode > WRITE_SET) return false;
    switch (w->field) {
        case SOURCE_RAM: return w->index < 16;
        case SOURCE_REG: return w->index < 4;
        case SOURCE_FLAGS: return w->index == 0;
        case SOURCE_PC: return w->index < 2;
    }
    return false;
}

static void prioritize(Fabric *f, size_t k) {
    Region tmp = f->regions[k];
    f->regions[k] = f->regions[0];
    f->regions[0] = tmp;
}

static void partition(Fabric *f) {
    Lane *l = f->lanes;
    for (size_t i = 0; i < f->count; ++i) {
        l[i].parent = f->strategy <= FABRIC_FLAT ? 0 : i;
        l[i].weight = 1;
        l[i].group = SIZE_MAX;
    }
    for (size_t i = 0; i < f->links; ++i) {
        const Wire *w = f->wires+i;
        if (w->trigger & ~f->devices[w->source].publish) join(l,w->source,w->target);
    }
    for (size_t i = 0; i < f->count; ++i) {
        size_t root = find(l,i);
        if (l[root].group == SIZE_MAX) l[root].group = f->groups++;
        l[i].group = l[root].group;
        ++f->regions[l[i].group].count;
    }
    for (size_t i = 0; i < f->links; ++i) {
        const Wire *w = f->wires+i;
        if (l[w->source].group == l[w->target].group)
            ++f->regions[l[w->source].group].size;
    }
    size_t a = 0, b = 0;
    for (size_t k = 0; k < f->groups; ++k) {
        Region *r = f->regions+k;
        r->first = a;
        r->start = b;
        a += r->count;
        b += r->size;
        r->count = r->size = 0;
    }
    for (size_t i = 0; i < f->count; ++i) {
        Region *r = f->regions+l[i].group;
        f->leaf[r->first+r->count++] = i;
    }
    for (size_t i = 0; i < f->links; ++i) {
        const Wire *w = f->wires+i;
        if (l[w->source].group != l[w->target].group) continue;
        Region *r = f->regions+l[w->source].group;
        f->edge[r->start+r->size++] = i;
    }
    if (f->strategy == FABRIC_ADAPT) {
        for (size_t i = 0; i < f->count; ++i) {
            const Device *d = f->devices+i;
            uint64_t mask = d->count == 64 ? UINT64_MAX : (UINT64_C(1)<<d->count)-1;
            if (d->publish & mask) {
                prioritize(f,l[i].group);
                break;
            }
        }
    }
}

void fabric_free(Fabric *f) {
    if (!f) return;
    free(f->devices);
    free(f->wires);
    free(f->leaf);
    free(f->edge);
    free(f->lanes);
    free(f->regions);
    free(f);
}

size_t fabric_groups(const Fabric *f) {
    return f ? f->groups : 0;
}

Fabric *fabric_new(const Device *d, size_t n, const Wire *w, size_t m, Strategy strategy) {
    if (!n || !d || (m && !w) || (unsigned)strategy > FABRIC_ADAPT ||
        n > SIZE_MAX/sizeof(Device) || n > SIZE_MAX/sizeof(Region) ||
        n > SIZE_MAX/sizeof(Lane) || m > SIZE_MAX/sizeof(Wire)) return NULL;
    for (size_t i = 0; i < n; ++i) {
        if (!d[i].engine || d[i].count > 64 || (d[i].count && !d[i].watch)) return NULL;
        for (size_t j = 0; j < d[i].count; ++j)
            if (d[i].watch[j].mask.flags > 15) return NULL;
    }
    for (size_t i = 0; i < m; ++i) if (!valid_wire(w+i,n)) return NULL;
    Fabric *f = calloc(1,sizeof *f);
    if (!f) return NULL;
    f->devices = malloc(n*sizeof *d);
    f->wires = m ? malloc(m*sizeof *w) : NULL;
    f->leaf = malloc(n*sizeof(size_t));
    f->edge = m ? malloc(m*sizeof(size_t)) : NULL;
    f->lanes = calloc(n,sizeof(Lane));
    f->regions = calloc(n,sizeof(Region));
    if (!f->devices || !f->leaf || !f->lanes || !f->regions || (m && (!f->wires || !f->edge))) {
        fabric_free(f);
        return NULL;
    }
    f->count = n;
    f->links = m;
    f->strategy = strategy;
    memcpy(f->devices,d,n*sizeof *d);
    size_t dst = 0;
    const WriteMode phases[] = {WRITE_SET,WRITE_XOR,WRITE_ADD};
    for (size_t j = 0; j < 3; ++j)
        for (size_t i = 0; i < m; ++i)
            if (w[i].mode == phases[j]) f->wires[dst++] = w[i];
    partition(f);
    return f;
}

static void charge(uint64_t *v, uint64_t a, bool *overflow) {
    if (UINT64_MAX-*v < a) {
        *v = UINT64_MAX;
        *overflow = true;
    } else *v += a;
}

static uint64_t product(uint64_t a, uint64_t b, bool *overflow) {
    if (a && b > UINT64_MAX/a) {
        *overflow = true;
        return UINT64_MAX;
    }
    return a*b;
}

static uint8_t payload(const Wire *w, Id4State s) {
    int x;
    switch (w->field) {
        case SOURCE_RAM: x = id4_get_ram(s,w->index); break;
        case SOURCE_REG: x = id4_get_reg(s,w->index); break;
        case SOURCE_FLAGS: x = s.flags; break;
        default: x = (s.pc>>(4*w->index))&15; break;
    }
    return (unsigned)(x*w->scale+w->bias)&15;
}

static uint64_t route(Fabric *f, const Region *region) {
    size_t len = region ? region->size : f->links;
    uint64_t n = 0;
    for (size_t j = 0; j < len; ++j) {
        const Wire *w = f->wires+(region ? f->edge[region->start+j] : j);
        const Id4Port *from = &f->lanes[w->source].trial;
        if (!(from->hits & w->trigger)) continue;
        Id4State *to = &f->lanes[w->target].current.state;
        uint8_t val = payload(w,from->state);
        if (w->mode == WRITE_ADD) val += id4_get_ram(*to,w->digit);
        if (w->mode == WRITE_XOR) val ^= id4_get_ram(*to,w->digit);
        to->ram = id4_set_ram(to->ram,w->digit,val);
        ++n;
    }
    return n;
}

static bool advance(Fabric *f, size_t i, uint64_t limit) {
    const Device *d = f->devices+i;
    Lane *l = f->lanes+i;
    Id4Run run;
    uint64_t before = engine_native_clocks(d->engine);
    if (!engine_query(d->engine,d->watch,d->count,l->current.state,limit,1,&run)) return false;
    uint64_t native = engine_native_clocks(d->engine)-before;
    if (!run.elapsed || run.elapsed > limit || (run.elapsed < limit && !run.hits) ||
        run.certified > run.elapsed || run.elapsed-run.certified != run.scalar || native > run.scalar)
        return false;
    Receipt *work = &f->work;
    charge(&work->queries,1,&work->saturated);
    charge(&work->native,native,&work->saturated);
    charge(&work->scalar,run.scalar-native,&work->saturated);
    charge(&work->certified,run.certified,&work->saturated);
    l->duration = run.elapsed;
    l->trial = (Id4Port){run.state,run.hits};
    return true;
}

static bool region_run(Fabric *f, Region *r, uint64_t limit) {
    bool folding = f->strategy == FABRIC_FLAT || f->strategy >= FABRIC_FOLD;
    size_t *members = f->leaf+r->first;
    r->dt = r->routed = r->folded = 0;
    r->overflow = false;
    for (size_t k = 0; k < r->count; ++k) {
        Lane *l = f->lanes+members[k];
        l->current.state = l->prior;
        l->mark = l->prior;
    }
    uint64_t clock = 0, fired = 0, distance = 0, width = 1;
    for (;;) {
        uint64_t dt = limit-r->dt;
        for (size_t k = 0; k < r->count; ++k) {
            size_t i = members[k];
            if (!advance(f,i,dt)) return false;
            dt = f->lanes[i].duration;
        }
        bool event = false;
        for (size_t k = 0; k < r->count; ++k) {
            size_t i = members[k];
            Lane *l = f->lanes+i;
            if (l->duration > dt) {
                charge(&f->work.replays,1,&f->work.saturated);
                if (!advance(f,i,dt) || l->duration != dt) return false;
            }
            l->current = l->trial;
            event |= (l->trial.hits & f->devices[i].publish) != 0;
        }
        r->dt += dt;
        if (event || r->dt == limit) return true;
        charge(&r->routed,route(f,r),&r->overflow);
        if (!folding) continue;
        bool same = true;
        for (size_t k = 0; k < r->count; ++k) {
            Lane *l = f->lanes+members[k];
            if (!id4_state_eq(l->current.state,l->mark)) {
                same = false;
                break;
            }
        }
        if (same) {
            uint64_t period = r->dt-clock, repeats = (limit-r->dt-1)/period;
            uint64_t jump = period*repeats;
            charge(&r->routed,product(r->routed-fired,repeats,&r->overflow),&r->overflow);
            r->folded = product(jump,r->count,&r->overflow);
            r->dt += jump;
            folding = false;
        } else if (++distance == width) {
            for (size_t k = 0; k < r->count; ++k) {
                Lane *l = f->lanes+members[k];
                l->mark = l->current.state;
            }
            fired = r->routed;
            clock = r->dt;
            distance = 0;
            width = width > UINT64_MAX/2 ? UINT64_MAX : width*2;
        }
    }
}

bool fabric_run(Fabric *f, Id4Port *ports, size_t n, uint64_t limit, uint64_t window, Receipt *out) {
    if (!f || !ports || !out || n != f->count || !window) return false;
    for (size_t i = 0; i < n; ++i) {
        if (ports[i].state.flags > 15) return false;
        f->lanes[i].current = (Id4Port){.state=ports[i].state};
    }
    Receipt *w = &f->work;
    *w = (Receipt){0};
    if (f->strategy == FABRIC_SYNC) window = 1;
    while (w->elapsed < limit && !w->signals) {
        uint64_t dt = limit-w->elapsed;
        if (dt > window) dt = window;
        for (size_t i = 0; i < n; ++i) f->lanes[i].prior = f->lanes[i].current.state;
        for (size_t k = 0; k < f->groups; ++k) {
            Region *r = f->regions+k;
            if (!region_run(f,r,dt)) return false;
            dt = r->dt;
        }
        for (size_t k = 0; k < f->groups; ++k) {
            Region *r = f->regions+k;
            if (r->dt > dt) {
                charge(&w->replays,1,&w->saturated);
                if (!region_run(f,r,dt) || r->dt != dt) return false;
            }
            charge(&w->routed,r->routed,&w->saturated);
            charge(&w->folded,r->folded,&w->saturated);
            w->saturated |= r->overflow;
        }
        charge(&w->routed,route(f,NULL),&w->saturated);
        w->elapsed += dt;
        for (size_t i = 0; i < n; ++i) {
            Id4Port *p = &f->lanes[i].current;
            p->hits &= f->devices[i].publish;
            w->signals += p->hits != 0;
        }
        if (w->signals && f->strategy == FABRIC_ADAPT) {
            for (size_t k = 0; k < f->groups; ++k) {
                const Region *r = f->regions+k;
                bool hit = false;
                for (size_t j = 0; j < r->count; ++j)
                    hit |= f->lanes[f->leaf[r->first+j]].current.hits != 0;
                if (hit) {
                    prioritize(f,k);
                    break;
                }
            }
        }
    }
    for (size_t i = 0; i < n; ++i) ports[i] = f->lanes[i].current;
    *out = *w;
    return true;
}
