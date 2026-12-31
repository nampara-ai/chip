#define _POSIX_C_SOURCE 200809L
#include "../fabric.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

enum { PAIRS=6, N=2*PAIRS+1, HORIZON=16384, WINDOW=384, CAPACITY=HORIZON/5+2 };
typedef struct {
    Id4Port ports[N];
    uint64_t tick, signals, routes;
} Frame;
typedef struct {
    Frame *frames;
    unsigned used;
    Receipt total;
} Trace;
typedef struct {
    unsigned beacon, start, mask;
    uint64_t publish;
    Id4Port ports[N];
    Wire wires[N];
} Layout;

static Id4Rom pair, counter;
static Id4Watch conditions[10];
static Frame expected[CAPACITY], sample[CAPACITY];
static const char *names[] = {"direct","flat","group","fold","adapt"};

static void init(void) {
    const uint8_t body[] = {0xb1,0x21,0xd2,0xfe,0xb0,0x11,0xc0,0xf9};
    const uint8_t clock[] = {0xb0,0x11,0xc0,0xe2,0xfc,0xb1,0x11,0xc1,0xf8};
    id4_rom_init(&pair,body,sizeof body);
    id4_rom_init(&counter,clock,sizeof clock);
    conditions[0] = (Id4Watch){.op_mask=255,.op_value=0xc0};
    for (unsigned k=0; k<=8; ++k) {
        uint64_t m = (1u<<k)-1;
        conditions[k+1] = (Id4Watch){.op_mask=255,.op_value=0xc0,.mask.ram=m,.value.ram=m};
    }
}

static Layout layout(unsigned last, int k) {
    unsigned beacon = last ? N-1 : 0;
    Layout a = {.beacon=beacon,.start=!last,.mask=k < 0 ? 0 : (1u<<k)-1,
                .publish=k < 0 ? 0 : 1u<<(k+1)};
    for (unsigned i=0; i<2*PAIRS; ++i) {
        unsigned j = a.start+i;
        a.ports[j].state = (Id4State){.regs=16,.ram=16*(i/2+1)+i};
        a.wires[j] = (Wire){j,a.start+(i^1),1,SOURCE_RAM,0,0,4,1,WRITE_ADD};
    }
    a.ports[beacon].state.regs = 16;
    a.wires[beacon] = (Wire){beacon,beacon,1,SOURCE_REG,0,2,-1,1,WRITE_SET};
    return a;
}

static void save(Trace *t, const Id4Port *p, uint64_t tick, uint64_t signals, uint64_t routes) {
    CHECK(t->used < CAPACITY);
    Frame *f = t->frames+t->used++;
    memcpy(f->ports,p,sizeof f->ports);
    f->tick = tick;
    f->signals = signals;
    f->routes = routes;
}

static void direct(const Layout *a, Id4Port *ports, Trace *out) {
    Id4State *clock = &ports[a->beacon].state;
    for (unsigned tick=1; tick<=HORIZON; ++tick) {
        for (unsigned j=a->start; j<a->start+2*PAIRS; j+=2) {
            Id4State l = ports[j].state, r = ports[j+1].state;
            uint8_t left = pair.bytes[l.pc], right = pair.bytes[r.pc];
            l = id4_step(l,left);
            r = id4_step(r,right);
            unsigned x = l.ram&15, y = r.ram&15;
            if (left == 0xc0) {
                r.ram = (r.ram&~UINT64_C(15)) | ((y+4*x+1)&15);
                ++out->total.routed;
            }
            if (right == 0xc0) {
                l.ram = (l.ram&~UINT64_C(15)) | ((x+4*y+1)&15);
                ++out->total.routed;
            }
            ports[j].state = l;
            ports[j+1].state = r;
        }
        uint8_t op = counter.bytes[clock->pc];
        *clock = id4_step(*clock,op);
        uint64_t hits = 0;
        if (op == 0xc0) {
            if ((clock->ram&a->mask) == a->mask) hits = a->publish;
            clock->ram = (clock->ram&~UINT64_C(3840)) | (((1u-clock->regs)&15u)<<8);
            ++out->total.routed;
        }
        if (hits || tick == HORIZON) {
            ports[a->beacon].hits = hits;
            out->total.signals += !!hits;
            save(out,ports,tick,!!hits,out->total.routed);
        }
    }
    out->total.scalar = N*HORIZON;
    out->total.elapsed = HORIZON;
}

static Fabric *construct(const Layout *a, Strategy method, Id4Engine **engines, Device *dev) {
    engines[0] = engine_new(&pair,ENGINE_AUTO);
    engines[1] = engine_new(&counter,ENGINE_AUTO);
    CHECK(engines[0] && engines[1]);
    for (unsigned i=0; i<N; ++i)
        dev[i] = i == a->beacon ? (Device){engines[1],conditions,10,a->publish}
                                : (Device){engines[0],conditions,1,0};
    Fabric *f = fabric_new(dev,N,a->wires,N,method);
    CHECK(f && fabric_groups(f) == (method == FABRIC_FLAT ? 1 : PAIRS+1));
    return f;
}

static void execute(Fabric *f, Id4Port *ports, Trace *out) {
    Receipt *t = &out->total;
    while (t->elapsed < HORIZON) {
        Receipt r;
        CHECK(fabric_run(f,ports,N,HORIZON-t->elapsed,WINDOW,&r));
        CHECK(r.elapsed && r.elapsed <= HORIZON-t->elapsed && !r.saturated);
        t->elapsed += r.elapsed;
        t->queries += r.queries;
        t->replays += r.replays;
        t->routed += r.routed;
        t->signals += r.signals;
        t->native += r.native;
        t->scalar += r.scalar;
        t->certified += r.certified;
        t->folded += r.folded;
        save(out,ports,t->elapsed,r.signals,t->routed);
    }
}

static bool identical(const Trace *x, const Trace *y) {
    if (x->used != y->used) return false;
    for (unsigned i=0; i<x->used; ++i) {
        const Frame *a = x->frames+i, *b = y->frames+i;
        if (a->tick != b->tick || a->signals != b->signals || a->routes != b->routes) return false;
        for (unsigned j=0; j<N; ++j)
            if (!id4_state_eq(a->ports[j].state,b->ports[j].state) || a->ports[j].hits != b->ports[j].hits)
                return false;
    }
    return true;
}

static void controls(Trace *x, const Trace *ref, unsigned beacon) {
    Frame *f = x->frames+x->used/2;
    f->ports[0].state.pc ^= 1;
    CHECK(!identical(x,ref));
    f->ports[0].state.pc ^= 1;
    f->ports[beacon].hits ^= 1;
    CHECK(!identical(x,ref));
    f->ports[beacon].hits ^= 1;
    ++f->tick;
    CHECK(!identical(x,ref));
    --f->tick;
    ++f->routes;
    CHECK(!identical(x,ref));
    --f->routes;
    CHECK(identical(x,ref));
}

static uint64_t signature(const Frame *f, const Layout *a) {
    uint64_t h = id4_state_hash(f->ports[a->beacon].state);
    for (unsigned j=0; j<2*PAIRS; ++j)
        h = id4_mix64(h^id4_state_hash(f->ports[a->start+j].state));
    return h;
}

static uint64_t stamp(clockid_t id) {
    struct timespec t;
    CHECK(clock_gettime(id,&t) == 0);
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}

static void trial(const Layout *a, int k, unsigned round, unsigned method, const Trace *ref, bool audit) {
    const Strategy methods[] = {FABRIC_SYNC,FABRIC_FLAT,FABRIC_GROUP,FABRIC_FOLD,FABRIC_ADAPT};
    Trace x = {.frames=sample};
    Id4Port p[N];
    Id4Engine *engines[2];
    Device devices[N];
    memcpy(p,a->ports,sizeof p);
    uint64_t cpu = stamp(CLOCK_THREAD_CPUTIME_ID), wall = stamp(CLOCK_MONOTONIC), setup = 0;
    if (method == 0) direct(a,p,&x);
    else {
        Fabric *f = construct(a,methods[method],engines,devices);
        setup = stamp(CLOCK_MONOTONIC)-wall;
        execute(f,p,&x);
        fabric_free(f);
        engine_free(engines[0]);
        engine_free(engines[1]);
    }
    wall = stamp(CLOCK_MONOTONIC)-wall;
    cpu = stamp(CLOCK_THREAD_CPUTIME_ID)-cpu;
    Receipt t = x.total;
    CHECK(identical(&x,ref) && t.signals == ref->total.signals && t.routed == ref->total.routed);
    CHECK(t.elapsed == HORIZON && t.scalar+t.native+t.certified+t.folded >= HORIZON*N);
    CHECK(t.replays || t.scalar+t.native+t.certified+t.folded == HORIZON*N);
    if (!round) controls(&x,ref,a->beacon);
    printf("%u,%d,%u,%s,%"PRIu64",%"PRIu64",%"PRIu64",%u,%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64
           ",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%016"PRIx64"\n",
           !!a->beacon,k,round,names[method],audit ? 0 : wall,audit ? 0 : cpu,audit ? 0 : setup,x.used,
           t.signals,t.routed,t.queries,t.replays,t.scalar,t.native,t.certified,t.folded,signature(sample+x.used-1,a));
}

static void dump(int k, const Trace *t) {
    for (unsigned i=0; i<t->used; ++i) {
        const Frame *f = t->frames+i;
        printf("%d %"PRIu64" %"PRIu64,k,f->tick,f->routes);
        for (unsigned j=0; j<N; ++j) {
            Id4State s = f->ports[j].state;
            printf(" %u %u %u %"PRIu64" %"PRIu64,s.pc,s.regs,s.flags,s.ram,f->ports[j].hits);
        }
        putchar('\n');
    }
}

int main(int argc, char **argv) {
    bool audit = argc==2 && !strcmp(argv[1],"--audit");
    bool oracle_only = argc==2 && !strcmp(argv[1],"--oracle");
    CHECK(audit || oracle_only || argc==1);
    init();
    if (!oracle_only) puts("last,k,round,method,wall_ns,cpu_ns,setup_ns,calls,signals,routes,queries,replays,scalar,native,certified,folded,end");
    for (unsigned i=0; i<20; ++i) {
        int k = i/2 ? 9-(int)(i/2) : -1;
        Layout a = layout(i%2,k);
        Trace oracle = {.frames=expected};
        Id4Port p[N];
        memcpy(p,a.ports,sizeof p);
        direct(&a,p,&oracle);
        if (oracle_only) {
            if (!(i%2)) dump(k,&oracle);
            continue;
        }
        for (unsigned round=0; round<(audit ? 1u : 6u); ++round)
            for (unsigned slot=0; slot<5; ++slot)
                trial(&a,k,round,(slot+round+i)%5,&oracle,audit);
    }
    return 0;
}
