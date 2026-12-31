#include "../engine.h"
#include <stdlib.h>

typedef struct {
    uint8_t kind, dst, src, arg, fall, jump;
} Decoded;

typedef Id4Run (*Routine)(Id4State, uint64_t);

typedef struct {
    uint8_t bytes[256];
    Id4Watch watch;
    size_t count;
    Routine call;
} Image;

#ifdef ID4_AOT
#include "aot.h"
#endif

struct Id4Engine {
    Id4Rom rom;
    EnginePolicy policy;
    Decoded op[256];
    Id4Runtime *exact;
    EngineStats stats;
    size_t count;
    Id4Watch watch[64];
    uint64_t active[256], demand;
    Routine call;
    bool bound, generic;
};

static uint64_t add(uint64_t x, uint64_t y) {
    return UINT64_MAX-x < y ? UINT64_MAX : x+y;
}

static uint64_t product(uint64_t x, uint64_t y) {
    return y && UINT64_MAX/y < x ? UINT64_MAX : x*y;
}

Id4Engine *engine_new(const Id4Rom *rom, EnginePolicy policy) {
    if (!rom || (unsigned)policy > ENGINE_EXACT) return NULL;
    Id4Engine *e = calloc(1,sizeof *e);
    if (!e) return NULL;
    e->rom = *rom;
    e->policy = policy;
    if (policy == ENGINE_NATIVE || policy == ENGINE_AUTO) {
        for (unsigned i = 0; i < 256; ++i) {
            unsigned ins = rom->bytes[i], x = ins & 15;
            e->op[i] = (Decoded){ins>>4,x>>2,x&3,x,i+1,i+(x^8)-8};
        }
    }
    return e;
}

uint64_t engine_native_clocks(const Id4Engine *e) {
    return e ? e->stats.native_clocks : 0;
}

EngineStats engine_stats(const Id4Engine *e) {
    if (!e) return (EngineStats){0};
    EngineStats s = e->stats;
    Id4Stats p = id4_stats(e->exact);
    s.builds = p.builds;
    s.bytes = sizeof *e+p.bytes;
    return s;
}

void engine_free(Id4Engine *e) {
    if (e) id4_runtime_free(e->exact);
    free(e);
}

static bool equal(const Id4Watch *a, const Id4Watch *b) {
    return a->op_value == b->op_value && a->op_mask == b->op_mask &&
           id4_state_eq(a->mask,b->mask) && id4_state_eq(a->value,b->value);
}

static void bind(Id4Engine *e, const Id4Watch *w, size_t n) {
    if (e->bound && e->count == n) {
        size_t i = 0;
        while (i < n && equal(w+i,e->watch+i)) ++i;
        if (i == n) return;
    }
    e->count = n;
    e->bound = true;
    e->demand = 0;
    e->call = NULL;
    if (n) memcpy(e->watch,w,n*sizeof *w);
#ifdef ID4_AOT
    for (size_t i = 0; !e->generic && i < sizeof images/sizeof *images; ++i) {
        const Image *a = images+i;
        if (n == a->count && (!n || equal(w,&a->watch)) && !memcmp(e->rom.bytes,a->bytes,256)) {
            e->call = a->call;
            break;
        }
    }
#endif
    if (n > 1) {
        memset(e->active,0,sizeof e->active);
        for (size_t k = 0; k < n; ++k) {
            unsigned free_bits = 255^w[k].op_mask;
            unsigned value = w[k].op_mask & w[k].op_value;
            for (unsigned x = free_bits;; x = (x-1)&free_bits) {
                e->active[value|x] |= UINT64_C(1)<<k;
                if (!x) break;
            }
        }
    }
}

static bool match(const Id4Watch *w, uint64_t ram, unsigned regs, unsigned pc, unsigned f) {
    return !(((ram^w->value.ram)&w->mask.ram) | ((regs^w->value.regs)&w->mask.regs) |
             ((pc^w->value.pc)&w->mask.pc) | ((f^w->value.flags)&w->mask.flags));
}

static Id4Run execute(Id4Engine *e, Id4State s, uint64_t limit) {
    if (e->call && !s.pc && limit) return e->call(s,limit);
    unsigned r[4] = {s.regs&15,(s.regs>>4)&15,(s.regs>>8)&15,s.regs>>12};
    unsigned f = s.flags, pc = s.pc;
    uint64_t ram = s.ram, hits = 0, ticks = 0;
    const Id4Watch *w = e->watch;
    while (ticks < limit) {
        unsigned ins = e->rom.bytes[pc];
        const Decoded *p = &e->op[pc];
        unsigned x = p->arg, d = p->dst, a = r[d], b = r[p->src], v;
        pc = p->fall;
        switch (p->kind) {
            case 1:
            case 2:
                if (p->kind == 2) b ^= 15;
                v = a+b+(p->kind == 2);
                f = (~(a^b)&(a^v)&8) | ((v>>3)&2);
                v &= 15;
                goto flags;
            case 3: v = a&b; goto flags;
            case 4: v = a|b; goto flags;
            case 5: v = a^b; goto flags;
            case 6: v = a^15; goto flags;
            case 7: v = (a<<1)&15; f = (f&8)|((a>>2)&2); goto flags;
            case 8: v = a>>1; f = (f&8)|((a&1)<<1); goto flags;
            case 9: r[0] = x; break;
            case 10: r[d] = b; break;
            case 11:
                d = 0;
                v = (ram>>(x*4))&15;
flags:
                r[d] = v;
                f = (f&10) | ((v>>1)&4) | (v == 0);
                break;
            case 12: ram = id4_set_ram(ram,x,r[0]); break;
            case 13: if (f&1) pc = p->jump; break;
            case 14: if (f&2) pc = p->jump; break;
            case 15: pc = p->jump; break;
        }
        ++ticks;
        if (!e->count) continue;
        uint64_t candidates = e->count == 1 ? !((ins^w->op_value)&w->op_mask) : e->active[ins];
        if (!candidates) continue;
        unsigned regs = r[0] | r[1]<<4 | r[2]<<8 | r[3]<<12;
        do {
            unsigned i = __builtin_ctzll(candidates);
            if (match(w+i,ram,regs,pc,f)) hits |= UINT64_C(1)<<i;
        } while ((candidates &= candidates-1));
        if (hits) break;
    }
    return (Id4Run){.elapsed=ticks,.scalar=ticks,.hits=hits,
        .state={ram,r[0] | r[1]<<4 | r[2]<<8 | r[3]<<12,pc,f}};
}

static Id4Run scalar(Id4Engine *e, const Id4Watch *w, size_t n, Id4State s, uint64_t limit) {
    Id4Run r = {.state=s};
    while (r.elapsed < limit) {
        ++r.elapsed;
        unsigned op = e->rom.bytes[s.pc];
        s = id4_step(s,op);
        for (size_t i = 0; i < n; ++i) {
            if (!((op^w[i].op_value)&w[i].op_mask) && match(w+i,s.ram,s.regs,s.pc,s.flags))
                r.hits |= UINT64_C(1)<<i;
        }
        if (r.hits) break;
    }
    r.scalar = r.elapsed;
    r.state = s;
    return r;
}

static void append(Id4Run *r, Id4Run next) {
    r->state = next.state;
    r->hits = next.hits;
    r->elapsed += next.elapsed;
    r->blocks += next.blocks;
    r->scalar += next.scalar;
    r->certified += next.certified;
}

bool engine_query(Id4Engine *e, const Id4Watch *w, size_t n, Id4State s,
                  uint64_t limit, uint64_t uses, Id4Run *out) {
    if (!e || !out || !uses || n > 64 || (n && !w) || s.flags > 15) return false;
    for (size_t i = 0; i < n; ++i) if (w[i].mask.flags > 15) return false;
    Id4Run r = {.state=s};
    uint64_t native = 0;
    bool auto_mode = e->policy == ENGINE_AUTO;
    if (limit && (auto_mode || e->policy == ENGINE_NATIVE)) bind(e,w,n);
    uint64_t demand = add(e->demand,product(uses,limit));
    bool promote = auto_mode && limit >= (1u<<16) && demand >= (UINT64_C(1)<<(e->call ? 26 : 24));
    if (promote && !e->exact) {
        r = execute(e,s,4096);
        native = r.elapsed;
    }
    if (!r.hits && r.elapsed < limit && (promote || e->policy == ENGINE_EXACT)) {
        if (!e->exact) e->exact = id4_runtime_new(&e->rom,(Id4Options){.policy=ID4_COMPOSE});
        if (e->exact) {
            Id4Run q;
            uint64_t allowance = auto_mode ? 8192 : UINT64_MAX;
            if (!id4_query(e->exact,w,n,r.state,limit-r.elapsed,allowance,uses,&q)) return false;
            append(&r,q);
            if (auto_mode && q.certified && !r.hits && r.elapsed < limit) {
                if (!id4_query(e->exact,w,n,r.state,limit-r.elapsed,UINT64_MAX,uses,&q)) return false;
                append(&r,q);
            }
        }
    }
    if (!r.hits && r.elapsed < limit) {
        if (auto_mode || e->policy == ENGINE_NATIVE) {
            Id4Run q = execute(e,r.state,limit-r.elapsed);
            native += q.elapsed;
            append(&r,q);
        } else append(&r,scalar(e,w,n,r.state,limit-r.elapsed));
    }
    e->demand = add(e->demand,r.elapsed);
    EngineStats *b = &e->stats;
    b->calls += 1;
    b->native_calls += native != 0;
    b->native_clocks += native;
    b->scalar_clocks += r.scalar-native;
    b->certified_clocks += r.certified;
    *out = r;
    return true;
}
