#define _POSIX_C_SOURCE 200809L
#include "dispatch.h"
#include <stdlib.h>
#include <inttypes.h>
#include <stdio.h>
#include <time.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d %s\n",__LINE__,#x); exit(1); } } while (0)
enum { N=16, WINDOW=1024, SPAN=4096, PHASES=7, TRIALS=8, CAP=SPAN/4+1 };
static const unsigned modes[PHASES][2] = {{0,0},{1,0},{0,0},{0,1},{1,1},{2,2},{0,0}};
static const char *names[] = {"auto","dense","sparse"};
static Device devices[N];
static Id4Rom rom[N];
static Wire links[2*N];
static const Id4Watch w[] = {
    {.op_mask=255,.op_value=192},
    {.op_mask=255,.op_value=192,.mask.ram=0x300,.value.ram=0x100},
    {.op_mask=255,.op_value=192,.mask.ram=0x30f,.value.ram=0x201},
    {.op_mask=255,.op_value=192,.mask.pc=255,.value.pc=22}
};

typedef struct {
    Id4Port port[N];
    uint64_t elapsed, routes, signals;
} Frame;
typedef struct {
    Frame frame[CAP];
    unsigned count;
    uint64_t routes, signals, total;
} Trace;
static Trace ref[PHASES], trial;
static Id4Port initial[N];

static void configure(void) {
    const uint8_t code[] = {0xb0,0x11,0xc0,0xfd};
    for (unsigned i = 0; i < N; ++i) {
        id4_rom_init(rom+i,code,sizeof code);
        devices[i] = (Device){NULL,w,4,(i==0 || i==N-1) ? 6 : 0};
        links[2*i] = (Wire){i,i^1,9,SOURCE_RAM,0,0,4,1,WRITE_ADD};
        links[2*i+1] = (Wire){i,(i+2)%N,8,SOURCE_REG,0,0,1,0,WRITE_SET};
        initial[i].state = (Id4State){.regs=16,.ram=(i/2)*2};
    }
}

static void edit(Id4Port *p, unsigned phase) {
    p[0].state.ram = (p[0].state.ram&15)+(modes[phase][0]<<8);
    p[N-1].state.ram = (p[N-1].state.ram&15)+(modes[phase][1]<<8);
}

static void save(Trace *t, const Id4Port *ports, uint64_t elapsed, uint64_t routed, uint64_t signals) {
    CHECK(t->count < CAP);
    t->routes += routed;
    t->signals += signals;
    t->total += elapsed;
    Frame *f = &t->frame[t->count++];
    f->elapsed = t->total;
    f->routes = t->routes;
    f->signals = signals;
    memcpy(f->port,ports,sizeof f->port);
}

static void oracle(void) {
    Id4Port p[N];
    memcpy(p,initial,sizeof p);
    for (unsigned k = 0; k < PHASES; ++k) {
        edit(p,k);
        uint64_t steps = 0, routed = 0;
        for (unsigned t = 1; t <= SPAN; ++t) {
            ++steps;
            uint64_t signals = 0;
            for (unsigned i = 0; i < N; ++i) {
                p[i].state = id4_step_rom(p[i].state,rom+i);
                p[i].hits = 0;
            }
            if (t%4 == 3) {
                for (unsigned i = 0; i < N; ++i) {
                    uint64_t x = p[i].state.ram;
                    if (!i || i == N-1) {
                        p[i].hits = (x>>8)==1 ? 2 : x==0x201 ? 4 : 0;
                        signals += !!p[i].hits;
                    }
                }
                for (unsigned i = 0; i < N; i+=2) {
                    uint64_t a = p[i].state.ram, b = p[i+1].state.ram;
                    p[i].state.ram = (a&~UINT64_C(15))|((a+4*b+1)&15);
                    p[i+1].state.ram = (b&~UINT64_C(15))|((b+4*a+1)&15);
                }
                routed += N;
            }
            if (signals || t==SPAN) {
                save(ref+k,p,steps,routed,signals);
                steps = routed = 0;
            }
        }
        CHECK(ref[k].routes == N*SPAN/4);
    }
}

static bool equal(const Trace *a, const Trace *b) {
    if (a->count != b->count || a->total != b->total || a->signals != b->signals || a->routes != b->routes)
        return false;
    for (unsigned k = 0; k < a->count; ++k) {
        const Frame *x = a->frame+k, *y = b->frame+k;
        if (x->routes != y->routes || x->signals != y->signals || x->elapsed != y->elapsed) return false;
        for (unsigned i = 0; i < N; ++i)
            if (!id4_state_eq(x->port[i].state,y->port[i].state) || x->port[i].hits != y->port[i].hits) return false;
    }
    return true;
}

static uint64_t stamp(clockid_t c) {
    struct timespec t;
    CHECK(clock_gettime(c,&t)==0);
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}

static void run(unsigned round, DispatchPolicy policy, bool audit) {
    Id4Port p[N];
    memcpy(p,initial,sizeof p);
    uint64_t cpu = stamp(CLOCK_THREAD_CPUTIME_ID), wall = stamp(CLOCK_MONOTONIC);
    Dispatch *plan = dispatch_compile(rom,devices,N,links,2*N,policy);
    CHECK(plan);
    uint64_t setup = stamp(CLOCK_MONOTONIC)-wall;
    uint64_t setup_cpu = stamp(CLOCK_THREAD_CPUTIME_ID)-cpu;
    DispatchStats a = dispatch_stats(plan);
    CHECK(a.groups == N/2 && a.live_links == N && a.live_watches == N+4 && a.candidates == N+4);
    for (unsigned k = 0; k < PHASES; ++k) {
        edit(p,k);
        trial.count = trial.routes = trial.signals = trial.total = 0;
        uint64_t queries = 0, replays = 0, native = 0, scalar = 0, folded = 0;
        cpu = stamp(CLOCK_THREAD_CPUTIME_ID);
        wall = stamp(CLOCK_MONOTONIC);
        while (trial.total < SPAN) {
            Receipt r;
            CHECK(dispatch_run(plan,p,N,SPAN-trial.total,WINDOW,&r));
            CHECK(r.elapsed && !r.saturated && !r.certified);
            save(&trial,p,r.elapsed,r.routed,r.signals);
            queries += r.queries;
            replays += r.replays;
            native += r.native;
            scalar += r.scalar;
            folded += r.folded;
        }
        wall = stamp(CLOCK_MONOTONIC)-wall;
        cpu = stamp(CLOCK_THREAD_CPUTIME_ID)-cpu;
        CHECK(equal(&trial,ref+k));
        if (!round) {
            trial.frame[0].port[1].state.flags ^= 1;
            CHECK(!equal(&trial,ref+k));
            trial.frame[0].port[1].state.flags ^= 1;
            ++trial.frame[0].routes;
            CHECK(!equal(&trial,ref+k));
        }
        DispatchStats b = dispatch_stats(plan);
        CHECK(b.dense_ticks-a.dense_ticks == scalar/N && scalar%N == 0);
        CHECK(!b.saturated && b.dense_ticks+b.sparse_ticks == SPAN*(k+1));
        CHECK(queries >= replays && scalar+native+folded >= N*SPAN && folded <= N*SPAN);
        printf("%u,%s,%u,%u,%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64
               ",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64
               ",%"PRIu64",%"PRIu64",%"PRIu64"\n",
               round,names[policy],k,trial.count,trial.signals,trial.routes,
               k||audit?0:setup,k||audit?0:setup_cpu,audit?0:wall,audit?0:cpu,
               b.dense_ticks-a.dense_ticks,b.sparse_ticks-a.sparse_ticks,b.switches-a.switches,
               b.prediction,b.dense_cost,b.sparse_cost,queries,replays,native,folded);
        a = b;
    }
    if (policy == DISPATCH_AUTO) CHECK(a.dense_ticks && a.sparse_ticks && a.switches >= 4);
    dispatch_free(plan);
}

int main(int argc, char **argv) {
    bool audit = argc == 2 && !strcmp(argv[1],"--audit");
    CHECK(audit || argc == 1);
    configure();
    oracle();
    puts("round,policy,phase,calls,signals,routes,setup,setup_cpu,wall,cpu,dense,sparse,switches,gap,dense_cost,sparse_cost,queries,replays,native,folded");
    for (unsigned i = 0; i < (audit ? 1 : TRIALS); ++i)
        for (unsigned j = 0; j < 3; ++j)
            run(i,(i+j)%3,audit);
}
