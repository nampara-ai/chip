#define _POSIX_C_SOURCE 200809L
#include "../runtime.h"
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <inttypes.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"failed line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

typedef Id4Run (*Monitor)(Id4State,uint64_t,const Id4Watch *);
typedef struct {
    Id4State initial, final;
    Id4Watch watches[2];
    uint64_t limit, elapsed, hits;
    unsigned key, count;
} Task;

#include "trials.h"
static Id4Rom images[20];

enum { NATIVE, STEP, FROZEN, COMPOSE, AUTO, HINT, FRESH, MODES };
typedef struct {
    Id4Runtime *runtime;
    Id4Events *pool[4];
    uint64_t builds, bytes;
} Client;

typedef struct {
    uint64_t cpu, wall;
} Timing;

static uint64_t stamp(clockid_t id) {
    struct timespec t;
    CHECK(!clock_gettime(id,&t));
    return UINT64_C(1000000000)*t.tv_sec+t.tv_nsec;
}

static Timing begin(void) {
    uint64_t wall = stamp(CLOCK_MONOTONIC);
    return (Timing){stamp(CLOCK_THREAD_CPUTIME_ID),wall};
}

static Timing finish(Timing t) {
    uint64_t cpu = stamp(CLOCK_THREAD_CPUTIME_ID);
    uint64_t wall = stamp(CLOCK_MONOTONIC);
    CHECK(cpu >= t.cpu && wall >= t.wall);
    return (Timing){cpu-t.cpu,wall-t.wall};
}

static Timing prepare(Client *c, unsigned method, const Id4Rom *rom, const Task *task) {
    if (method == NATIVE) return (Timing){0};
    if (method == FROZEN) {
        CHECK(task->key < 4);
        if (c->pool[task->key]) return (Timing){0};
        Timing t = begin();
        Id4Events *p = id4_events_new(rom,task->watches,task->count,0);
        Timing dt = finish(t);
        CHECK(p);
        c->pool[task->key] = p;
        ++c->builds;
        c->bytes += id4_events_info(p).bytes;
        return dt;
    }
    if (c->runtime) return (Timing){0};
    Id4Policy policy = method == STEP ? ID4_STEP : method == COMPOSE || method == FRESH ? ID4_COMPOSE : ID4_AUTO;
    Timing t = begin();
    c->runtime = id4_runtime_new(rom,(Id4Options){.policy=policy});
    Timing dt = finish(t);
    CHECK(c->runtime);
    return dt;
}

static void drop(Client *c) {
    if (c->runtime) id4_runtime_free(c->runtime);
    for (unsigned k = 0; k < 4; ++k) if (c->pool[k]) id4_events_free(c->pool[k]);
    *c = (Client){0};
}

static Id4Run answers[65536];

static void sample(Client *c, unsigned image, unsigned row, unsigned method, unsigned n, uint64_t uses) {
    const Task *task = &tasks[row];
    const Id4Rom *rom = &images[image];
    Timing setup = prepare(c,method,rom,task);
    CHECK(n <= sizeof answers/sizeof *answers && uses >= n);
    Monitor volatile fn = image < 18 ? monitors[image] : NULL;
    Timing t = begin();
    for (unsigned i = 0; i < n; ++i) {
        if (method == NATIVE) answers[i] = fn(task->initial,task->limit,NULL);
        else if (method == FROZEN) answers[i] = id4_until(c->pool[task->key],task->initial,task->limit);
        else CHECK(id4_query(c->runtime,task->watches,task->count,task->initial,task->limit,UINT64_MAX,
                             method == HINT ? uses-i : 1,answers+i));
    }
    Timing query = finish(t);
    uint64_t totals[4] = {0};
    for (unsigned i = 0; i < n; ++i) {
        Id4Run a = answers[i];
        CHECK(id4_state_eq(task->final,a.state) && a.hits == task->hits && a.elapsed == task->elapsed);
        if (method == NATIVE) a.scalar = a.elapsed;
        CHECK(a.certified <= a.elapsed && a.scalar == a.elapsed-a.certified);
        CHECK(a.blocks <= a.certified && !!a.certified == !!a.blocks);
        totals[0] += a.certified;
        totals[1] += a.scalar;
        totals[2] += a.blocks;
        totals[3] += a.blocks != 0;
    }
    Id4Stats s = c->runtime ? id4_stats(c->runtime) : (Id4Stats){.builds=c->builds,.bytes=c->bytes};
    Id4Run a = answers[n-1];
    uint64_t record[] = {image,row,method,n,method == HINT ? uses : 1,setup.cpu,setup.wall,query.cpu,query.wall,
                         a.state.ram,a.state.regs,a.state.pc,a.state.flags,a.hits,a.elapsed,
                         totals[0],totals[1],totals[2],totals[3],
                         s.queries,s.cache_hits,s.evictions,s.builds,s.powers,s.bindings,s.failures,
                         s.stepped_calls,s.compiled_calls,s.certificates,s.bytes,s.levels,s.nodes};
    for (size_t i = 0; i < sizeof record/sizeof *record; ++i) printf("%" PRIu64 " ",record[i]);
    puts("");
    if (method == FRESH) drop(c);
}

int main(void) {
    for (unsigned i = 0; i < 20; ++i) id4_rom_init(images+i,roms[i].bytes,roms[i].length);
    for (unsigned i = 0; i < 18; ++i) {
        Client c[MODES] = {0};
        unsigned n = batch[i];
        for (unsigned pass = 0; pass <= 5; ++pass) {
            for (unsigned k = 0; k < 6; ++k) {
                unsigned m = (i + (pass&1 ? 5-k : k))%6;
                sample(c+m,i,i,m,pass ? n : 1,pass ? n*(6-pass) : 1+n*5);
            }
        }
        for (unsigned k = 0; k < MODES; ++k) drop(c+k);
        fflush(stdout);
    }
    for (unsigned i = 18; i < 20; ++i) {
        Client c[MODES] = {0};
        for (unsigned j = 0; j < 9; ++j) {
            for (unsigned k = 0; k < 6; ++k) {
                unsigned m = 1+((i-18) + (j&1 ? 5-k : k))%6;
                sample(c+m,i,18+9*(i-18)+j,m,1,j < 8 ? 8-j : 1);
            }
        }
        for (unsigned k = 0; k < MODES; ++k) drop(c+k);
        fflush(stdout);
    }
}
