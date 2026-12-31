#define _POSIX_C_SOURCE 200809L
#include "map.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

enum { PAIRS=15, N=2*PAIRS, ARMED=11, TARGET=1, TRIALS=7 };
static const uint8_t code[] = {0xb1,0x21,0xd2,0xfe,0xb0,0x11,0xc0,0xf9};
static const Id4Watch watch[] = {
    {.op_mask=255,.op_value=0xc0},
    {.op_mask=255,.op_value=0xc0,.mask.ram=256,.value.ram=256}
};
static const uint64_t horizon = UINT64_C(1000000000000123);
static Id4Rom rom;
static Id4Unit leaves[N], flat;
static Id4Link links[N+1];
static Id4Port initial[N];

static unsigned pos(unsigned i) {
    return (7*i+3)%N;
}

static unsigned stride(unsigned m) {
    return 3*m+4;
}

static uint64_t gcd(uint64_t a, uint64_t b) {
    while (b) {
        uint64_t t = a%b;
        a = b;
        b = t;
    }
    return a;
}

static Id4State predict(unsigned m, uint64_t t) {
    unsigned l = stride(m), r = t%l, low = ((t/l)%8)*2;
    unsigned a = (low+15)%16, pc = 0, extra = 0;
    if (r == 1) {
        a = m;
        pc = 1;
    } else if (r >= 2 && r <= l-4) {
        a = m-1-(r-2)/3;
        extra = 2 + 8*(a == 7);
        pc = r%3 == 2 ? 2 : r%3 == 1 ? 1 : a ? 3 : 4;
    } else if (r == l-3) {
        a = low;
        extra = 2;
        pc = 5;
    } else if (r >= l-2) {
        a = low+1;
        pc = r == l-2 ? 6 : 7;
        if (pc == 7) low = (low+2)%16;
    }
    return (Id4State){.ram=16*m+low,.regs=16+a,.pc=pc,.flags=extra+4*(a>=8)+(a==0)};
}

static uint64_t routes(uint64_t t) {
    uint64_t total = 0;
    for (unsigned m = 1; m <= PAIRS; ++m) total += 2*((t+1)/stride(m));
    return total;
}

static uint64_t setup(Id4Runtime *rt) {
    uint64_t period = 1;
    for (unsigned i = 0; i < N; ++i) {
        unsigned m = i/2+1, l = stride(m);
        leaves[pos(i)] = (Id4Unit){.runtime=rt,.watch=watch,.count=2};
        links[i] = (Id4Link){pos(i),pos(i^1),1,0,1};
        Id4State start = {.regs=31,.flags=4,.ram=m*16}, s = start;
        initial[pos(i)].state = s;
        CHECK(id4_state_eq(predict(m,0),s));
        for (unsigned k = 1; k <= 8*l; ++k) {
            uint8_t op = rom.bytes[s.pc];
            s = id4_step(s,op);
            CHECK((op == 0xc0) == ((k+1)%l == 0));
            if (op == 0xc0) s.ram = id4_set_ram(s.ram,0,(s.ram+1)&15);
            CHECK(id4_state_eq(s,predict(m,k)));
            CHECK(id4_state_eq(s,start) == (k == 8*l));
        }
        period = period/gcd(period,8*l)*(8*l);
    }
    links[N] = (Id4Link){pos(2*(ARMED-1)),pos(TARGET),2,3,1};
    flat = (Id4Unit){.children=leaves,.arity=N,.links=links,.routes=N+1,.forward=2,.fold=true};
    return period;
}

static Id4TreeRun synchronous(Id4Port *p, uint64_t limit) {
    Id4TreeRun run = {0};
    while (run.elapsed < limit && !run.signals) {
        ++run.elapsed;
        for (unsigned i = 0; i < N; ++i) {
            Id4State *s = &p[i].state;
            uint8_t op = rom.bytes[s->pc];
            *s = id4_step(*s,op);
            p[i].hits = op == 0xc0 ? 1+2*!!(s->ram&256) : 0;
        }
        for (unsigned i = 0; i <= N; ++i) {
            Id4Link l = links[i];
            if (!(p[l.source].hits & l.trigger)) continue;
            ++run.routes;
            Id4State *s = &p[l.target].state;
            s->ram = id4_set_ram(s->ram,l.digit,id4_get_ram(*s,l.digit)+l.delta);
        }
        for (unsigned i = 0; i < N; ++i) run.signals += !!(p[i].hits &= 2);
    }
    return run;
}

static void validate(const Id4Port *p, Id4TreeRun run, uint64_t start, uint64_t dt, bool event) {
    uint64_t t = start+dt;
    CHECK(!run.saturated && !run.certified && run.elapsed == dt && run.signals == 2*event);
    CHECK(run.routes == routes(t)-routes(start)+event);
    for (unsigned i = 0; i < N; ++i) {
        unsigned m = i/2+1;
        Id4State expected = predict(m,t);
        if (start && m == ARMED) expected.ram += 256;
        if (event && i == TARGET) expected.ram += 4096;
        CHECK(id4_state_eq(expected,p[pos(i)].state));
        CHECK(p[pos(i)].hits == (event && m == ARMED ? 2 : 0));
    }
}

static Id4TreeRun check_long(const Id4Partition *map, uint64_t t, Id4Port *p) {
    memcpy(p,initial,sizeof initial);
    Id4TreeRun r;
    CHECK(id4_partition_until(map,p,N,t,UINT64_MAX,&r));
    validate(p,r,0,t,false);
    CHECK(!r.replays && r.folds == PAIRS && r.scalar+r.folded == N*t && r.queries < 1000);
    return r;
}

static uint64_t stamp(clockid_t clock) {
    struct timespec t;
    CHECK(!clock_gettime(clock,&t));
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}

static void measure(void) {
    const char *methods[] = {"synchronous","flat","mapped","folded"};
    uint64_t clocks[] = {128,4096,65536,horizon};
    puts("clocks,trial,method,wall_ns,cpu_ns,mapper_wall_ns,scalar,folded,queries");
    for (unsigned h = 0; h < 4; ++h) {
        uint64_t t = clocks[h];
        for (unsigned j = 0; j <= TRIALS; ++j) for (unsigned k = 0; k < 4; ++k) {
            unsigned method = (k+j)%4;
            if (t == horizon && method != 3) continue;
            Id4Port p[N];
            memcpy(p,initial,sizeof p);
            Id4TreeRun r;
            uint64_t cpu = stamp(CLOCK_THREAD_CPUTIME_ID), wall = stamp(CLOCK_MONOTONIC);
            Id4Partition *map = method >= 2 ? id4_partition_new(&flat,method == 3) : NULL;
            uint64_t construction = method >= 2 ? stamp(CLOCK_MONOTONIC)-wall : 0;
            if (method == 0) {
                r = synchronous(p,t);
                r.scalar = N*t;
            } else if (method == 1) CHECK(id4_tree_until(&flat,p,N,t,UINT64_MAX,&r));
            else CHECK(id4_partition_until(map,p,N,t,UINT64_MAX,&r));
            id4_partition_free(map);
            wall = stamp(CLOCK_MONOTONIC)-wall;
            cpu = stamp(CLOCK_THREAD_CPUTIME_ID)-cpu;
            validate(p,r,0,t,false);
            if (method == 3 && t >= 4096) CHECK(r.folds == PAIRS);
            if (method != 3) CHECK(!r.folds);
            printf("%"PRIu64",%u,%s,%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64",%"PRIu64"\n",
                t,j,methods[method],wall,cpu,construction,r.scalar,r.folded,r.queries);
        }
    }
}

int main(int argc, char **argv) {
    id4_rom_init(&rom,code,sizeof code);
    Id4Runtime *rt = id4_runtime_new(&rom,(Id4Options){.policy=ID4_STEP});
    CHECK(rt);
    uint64_t period = setup(rt);
    CHECK(period > horizon);
    Id4Partition *map = id4_partition_new(&flat,true);
    CHECK(id4_partition_count(map) == PAIRS);
    Id4Port p[N], saved[N];
    check_long(map,4096,p);
    Id4TreeRun r = check_long(map,horizon,p);
    unsigned l = stride(ARMED), delay = l-1-horizon%l;
    if (!delay) delay = l;
    for (unsigned i = 0; i < 2; ++i) p[pos(2*(ARMED-1)+i)].state.ram |= 256;
    memcpy(saved,p,sizeof p);
    for (unsigned dt = delay-1; dt <= delay+1; ++dt) {
        memcpy(p,saved,sizeof p);
        Id4TreeRun next;
        CHECK(id4_partition_until(map,p,N,dt,UINT64_MAX,&next));
        validate(p,next,horizon,dt < delay ? dt : delay,dt >= delay);
    }
    CHECK(!id4_stats(rt).builds);
    if (argc == 1) {
        printf("leaves=%d components=%zu period=%"PRIu64" horizon=%"PRIu64" routes=%"PRIu64
               " folds=%"PRIu64" scalar=%"PRIu64" folded=%"PRIu64" queries=%"PRIu64
               " delay=%u ties=2 builds=0\n",N,id4_partition_count(map),period,horizon,
               r.routes,r.folds,r.scalar,r.folded,r.queries,delay);
    } else {
        CHECK(argc == 2 && !strcmp(argv[1],"--time"));
        measure();
    }
    id4_partition_free(map);
    id4_runtime_free(rt);
}
