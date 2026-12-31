#include "hyper_id4.h"
#include <inttypes.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    uint64_t cycles, rounds, edges, edge_cycles;
} Counts;

static Counts counters(const Id4JitModule *module) {
    return (Counts){jit_evaluated_cycles(module),jit_evaluated_rounds(module),
                    jit_edge_rounds(module),jit_edge_cycles(module)};
}

static bool equal(Counts a, Counts b) {
    return a.cycles == b.cycles && a.rounds == b.rounds &&
           a.edges == b.edges && a.edge_cycles == b.edge_cycles;
}

static void *reset_thread(void *arg) {
    Id4JitModule *module = arg;
    Id4State s = id4_state_zero();
    if (!equal(counters(module),(Counts){0})) return arg;
    module->fn(&s,0);
    return equal(counters(module),(Counts){0}) && id4_state_eq(s,id4_state_zero()) ? NULL : arg;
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
    Id4State expected = id4_state_zero(), half = expected;
    for (uint64_t j = 0; j < clocks; ++j) {
        if (j == clocks/2) half = expected;
        expected = id4_step_rom(expected,&rom);
    }
    if (!equal(counters(NULL),(Counts){0})) return 3;
    for (unsigned mode = 0; mode <= 1; ++mode) {
        Id4JitModule module = {0};
        bool ok = mode ? jit_compile_exact(&module,&rom) : jit_compile_rom(&module,&rom);
        if (!ok || !equal(counters(&module),(Counts){0})) return 4;
        Id4State s = id4_state_zero();
        module.fn(&s,clocks);
        Counts c = counters(&module);
        if (!id4_state_eq(s,expected) || (!mode && !equal(c,(Counts){0}))) return 5;
        pthread_t worker;
        void *result;
        if (pthread_create(&worker,NULL,reset_thread,&module) ||
            pthread_join(worker,&result) || result || !equal(c,counters(&module))) return 6;
        module.fn(&s,0);
        if (!id4_state_eq(s,expected) || !equal(counters(&module),(Counts){0})) return 7;
        s = id4_state_zero();
        module.fn(&s,clocks/2);
        if (!id4_state_eq(s,half)) return 8;
        module.fn(&s,clocks-clocks/2);
        if (!id4_state_eq(s,expected)) return 9;
        jit_free(&module);
        if (!equal(counters(&module),(Counts){0})) return 10;
        if (mode) printf("%u %u %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n",
                         s.pc,s.regs,s.flags,s.ram,c.cycles,c.rounds,c.edges,c.edge_cycles);
    }
    return 0;
}
