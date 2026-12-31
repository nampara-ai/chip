#include "../runtime.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

static uint64_t number(uint64_t max) {
    uint64_t n;
    if (scanf("%" SCNu64, &n) != 1 || n > max) exit(2);
    return n;
}

static Id4State state(void) {
    Id4State x;
    x.ram = number(UINT64_MAX);
    x.regs = number(UINT16_MAX);
    x.pc = number(UINT8_MAX);
    x.flags = number(15);
    return x;
}

static void emit(Id4Run r) {
    printf("%" PRIu64 " %u %u %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " ",
           r.state.ram, (unsigned)r.state.regs, (unsigned)r.state.pc, (unsigned)r.state.flags,
           r.elapsed, r.hits, r.certified, r.scalar, r.blocks);
}

static void report(Id4Stats s) {
    printf("%" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64
           " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %u %u\n", s.queries, s.cache_hits,
           s.evictions, s.builds, s.powers, s.bindings, s.failures, s.stepped_calls, s.compiled_calls,
           s.certificates, s.bytes, s.levels, s.nodes);
}

int main(void) {
    uint8_t data[256];
    for (unsigned i = 0; i < sizeof data; ++i) data[i] = number(UINT8_MAX);
    Id4Rom rom;
    id4_rom_init(&rom, data, sizeof data);
    Id4Options options;
    options.nodes = number(1u << 22);
    options.slots = number(64);
    options.policy = number(ID4_COMPOSE);
    Id4Runtime *rt = id4_runtime_new(&rom, options);
    if (!rt) return 3;
    unsigned n = number(256);
    for (unsigned i = 0; i < n; ++i) {
        Id4Watch w[64];
        unsigned count = number(64);
        for (unsigned j = 0; j < count; ++j) {
            w[j].mask = state();
            w[j].op_mask = number(UINT8_MAX);
            w[j].value = state();
            w[j].op_value = number(UINT8_MAX);
        }
        Id4State start = state();
        uint64_t limit = number(UINT64_MAX);
        uint64_t actions = number(UINT64_MAX);
        uint64_t hint = number(UINT64_MAX);
        Id4Run a, b = {0};
        if (!id4_query(rt, count ? w : NULL, count, start, limit, actions, hint, &a)) return 4;
        if (a.elapsed > limit) return 5;
        if (!a.hits && a.elapsed < limit &&
            !id4_query(rt, count ? w : NULL, count, a.state, limit-a.elapsed, UINT64_MAX, hint, &b)) return 6;
        emit(a);
        emit(b);
        report(id4_stats(rt));
    }
    id4_runtime_free(rt);
    return ferror(stdout) ? 7 : 0;
}
