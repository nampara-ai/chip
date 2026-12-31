#define _POSIX_C_SOURCE 200809L
#include "hyper_id4.h"
#include <inttypes.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    uint64_t cycles, rounds, edges, edge_cycles, probes, history;
} Counts;

typedef struct {
    const Id4JitModule *module;
    uint64_t bytes, build_ns;
} Index;

static Counts counters(const Id4JitModule *module) {
    return (Counts){jit_evaluated_cycles(module),jit_evaluated_rounds(module),
                    jit_edge_rounds(module),jit_edge_cycles(module),
                    jit_stream_probes(module),jit_stream_history(module)};
}

static bool equal(Counts a, Counts b) {
    return a.cycles == b.cycles && a.rounds == b.rounds &&
           a.edges == b.edges && a.edge_cycles == b.edge_cycles &&
           a.probes == b.probes && a.history == b.history;
}

static bool stable(Index index) {
    return jit_stream_bytes(index.module) == index.bytes &&
           jit_stream_build_ns(index.module) == index.build_ns;
}

static bool empty(const Id4JitModule *m) {
    return equal(counters(m),(Counts){0}) && stable((Index){m,0,0});
}

static void *reset_thread(void *arg) {
    Index index = *(Index *)arg;
    Id4State s = id4_state_zero();
    if (!equal(counters(index.module),(Counts){0}) || !stable(index)) return arg;
    index.module->fn(&s,0);
    return equal(counters(index.module),(Counts){0}) && stable(index) &&
           id4_state_eq(s,id4_state_zero()) ? NULL : arg;
}

typedef struct {
    pthread_barrier_t start;
    Id4JitModule *module;
    uint64_t clocks;
    Id4State state;
    Counts counts;
    Index index;
} Parallel;

static void rendezvous(pthread_barrier_t *start) {
    int result = pthread_barrier_wait(start);
    if (result && result != PTHREAD_BARRIER_SERIAL_THREAD) abort();
}

static void *query_thread(void *arg) {
    Parallel *work = arg;
    Id4JitModule *module = work->module;
    rendezvous(&work->start);
    module->fn(&work->state, work->clocks);
    work->counts = counters(module);
    work->index = (Index){module,jit_stream_bytes(module),jit_stream_build_ns(module)};
    module->fn(&work->state, 0);
    return equal(counters(module),(Counts){0}) ? NULL : arg;
}

static bool concurrent(Id4JitModule *module, uint64_t clocks, Id4State previous, Id4State *s) {
    Parallel work = {.module=module,.clocks=clocks-1,.state=id4_state_zero()};
    if (pthread_barrier_init(&work.start,NULL,2)) return false;
    pthread_t worker;
    void *result;
    if (pthread_create(&worker,NULL,query_thread,&work)) return false;
    rendezvous(&work.start);
    module->fn(s,clocks);
    if (pthread_join(worker,&result) || pthread_barrier_destroy(&work.start) || result) return false;
    if (!id4_state_eq(work.state,previous) || !work.index.bytes || !stable(work.index)) return false;
    if (work.counts.rounds <= work.counts.edges || work.counts.cycles <= work.counts.edge_cycles) return false;
    return counters(module).rounds != 0;
}

int main(int argc, char **argv) {
    if (argc != 3) return 2;
    uint8_t image[256];
    unsigned n = strlen(argv[1])/2;
    uint64_t clocks = strtoull(argv[2],NULL,10);
    if (!n || n > 256 || 2*n != strlen(argv[1]) || clocks < 2) return 2;
    for (unsigned i = 0; i < n; ++i)
        if (sscanf(argv[1]+2*i,"%2hhx",image+i) != 1) return 2;
    Id4Rom rom;
    id4_rom_init(&rom,image,n);
    Id4State expected = id4_state_zero(), half = expected, previous = expected;
    for (uint64_t j = 0; j < clocks; ++j) {
        if (j == clocks/2) half = expected;
        if (j == clocks-1) previous = expected;
        expected = id4_step_rom(expected,&rom);
    }
    if (!empty(NULL)) return 3;
    for (unsigned mode = 0; mode <= 1; ++mode) {
        Id4JitModule module = {0};
        bool ok = mode ? jit_compile_exact(&module,&rom) : jit_compile_rom(&module,&rom);
        if (!ok || !empty(&module)) return 4;
        Id4State s = id4_state_zero();
        if (jit_expect_queries(&module,0) || jit_expect_queries(&module,1)!=(bool)mode) return 12;
        module.fn(&s,clocks);
        Counts c = counters(&module);
        Index index = {&module,jit_stream_bytes(&module),jit_stream_build_ns(&module)};
        if (!id4_state_eq(s,expected) || (!mode && !empty(&module))) return 5;
        pthread_t worker;
        void *result;
        if (pthread_create(&worker,NULL,reset_thread,&index) ||
            pthread_join(worker,&result) || result || !equal(c,counters(&module))) return 6;
        module.fn(&s,0);
        if (!id4_state_eq(s,expected) || !equal(counters(&module),(Counts){0}) || !stable(index)) return 7;
        s = id4_state_zero();
        module.fn(&s,clocks/2);
        if (!id4_state_eq(s,half) || !stable(index)) return 8;
        module.fn(&s,clocks-clocks/2);
        if (!id4_state_eq(s,expected) || !stable(index)) return 9;
        if (mode && clocks > (UINT64_C(1)<<26)) {
            if (jit_stream_kind(&module) || index.bytes) return 13;
            if (!jit_expect_queries(&module,UINT64_MAX)) return 14;
            s=id4_state_zero();
            if (!concurrent(&module,clocks,previous,&s) || !id4_state_eq(s,expected)) return 11;
            Index built={&module,jit_stream_bytes(&module),jit_stream_build_ns(&module)};
            if (jit_stream_kind(&module)!=2 || built.bytes!=8388544) return 15;
            Counts priced=counters(&module);
            if (priced.cycles!=c.cycles || priced.rounds!=c.rounds || priced.edges>=priced.rounds) return 16;
            s=id4_state_zero();
            module.fn(&s,clocks/2);
            if (!id4_state_eq(s,half)) return 17;
            module.fn(&s,clocks-clocks/2);
            if (!id4_state_eq(s,expected) || !stable(built)) return 18;
        }
        jit_free(&module);
        if (jit_expect_queries(&module,1) || jit_stream_kind(&module)) return 19;
        if (!empty(&module)) return 10;
        if (mode) printf("%u %u %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64
                         " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n",
                         s.pc,s.regs,s.flags,s.ram,c.cycles,c.rounds,c.edges,c.edge_cycles,
                         index.bytes,c.probes,c.history);
    }
    return 0;
}
