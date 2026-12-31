#include "../events.h"

#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

static Id4State next_state(void) {
    Id4State s = {0};
    if (scanf("%" SCNu64 "%" SCNu16 "%" SCNu8 "%" SCNu8, &s.ram, &s.regs, &s.pc, &s.flags) != 4)
        exit(2);
    return s;
}

int main(void) {
    uint8_t data[256];
    for (size_t i = 0; i < sizeof data; ++i)
        if (scanf("%" SCNu8, &data[i]) != 1) return 3;
    Id4Rom rom;
    id4_rom_init(&rom, data, sizeof data);
    unsigned sets;
    if (scanf("%u", &sets) != 1) return 4;
    for (unsigned p = 0; p < sets; ++p) {
        Id4Watch watches[64];
        unsigned n, trials;
        if (scanf("%u %u", &n, &trials) != 2 || n > 64) return 5;
        for (unsigned j = 0; j < n; ++j) {
            watches[j].mask = next_state();
            watches[j].value = next_state();
            if (scanf("%" SCNu8 "%" SCNu8, &watches[j].op_mask, &watches[j].op_value) != 2) return 6;
        }
        Id4Events *plan = id4_events_new(&rom, n ? watches : NULL, n, 0);
        if (!plan) return 7;
        Id4EventInfo meta = id4_events_info(plan);
        printf("%u %u %u %zu\n", meta.levels, meta.nodes, meta.head, meta.bytes);
        for (unsigned j = 0; j < trials; ++j) {
            Id4State init = next_state();
            uint64_t limit;
            if (scanf("%" SCNu64, &limit) != 1) return 8;
            Id4Run r = id4_until(plan, init, limit);
            printf("%" PRIu64 " %" PRIu16 " %" PRIu8 " %" PRIu8 " %" PRIu64 " %" PRIu64
                   " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n", r.state.ram, r.state.regs,
                   r.state.pc, r.state.flags, r.elapsed, r.hits, r.certified, r.scalar, r.blocks);
        }
        id4_events_free(plan);
    }
    return 0;
}
