#include "events.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

static uint64_t read_value(uint64_t max) {
    uint64_t n;
    if (scanf("%" SCNu64, &n) != 1 || n > max) exit(2);
    return n;
}

static Id4State read_state(void) {
    Id4State s;
    s.pc = read_value(UINT8_MAX);
    s.regs = read_value(UINT16_MAX);
    s.flags = read_value(15);
    s.ram = read_value(UINT64_MAX);
    return s;
}

static void emit(Id4Run r) {
    printf("%u %u %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64
           " %" PRIu64 " %" PRIu64 "\n",
           (unsigned)r.state.pc, (unsigned)r.state.regs, (unsigned)r.state.flags,
           r.state.ram, r.elapsed, r.hits, r.certified, r.scalar, r.blocks);
}

int main(void) {
    uint8_t image[256];
    Id4Rom rom;
    Id4Watch watch[64];
    size_t length = read_value(256);
    for (size_t i = 0; i < length; ++i) image[i] = read_value(255);
    id4_rom_init(&rom, image, length);
    size_t count = read_value(64);
    for (size_t i = 0; i < count; ++i) {
        watch[i].mask = read_state();
        watch[i].value = read_state();
        watch[i].op_mask = read_value(255);
        watch[i].op_value = read_value(255);
    }
    unsigned nodes = read_value(UINT32_MAX);
    unsigned required = read_value(64);
    Id4Events *plan = id4_events_new(&rom, watch, count, nodes);
    if (!plan) return 3;
    Id4EventInfo info = id4_events_info(plan);
    if (info.levels < required) {
        fprintf(stderr, "Distant test requires %u levels, got %u at %u nodes\n",
                required, info.levels, info.nodes);
        id4_events_free(plan);
        return 4;
    }
    printf("%u %u %u %zu\n", info.levels, info.nodes, info.head, info.bytes);
    size_t runs = read_value(UINT32_MAX);
    for (size_t i = 0; i < runs; ++i) {
        Id4State start = read_state();
        uint64_t limit = read_value(UINT64_MAX);
        uint64_t fuel = read_value(65536);
        Id4Run safe = id4_until_bounded(plan, start, limit, 65536);
        if (safe.elapsed > limit || (!safe.hits && safe.elapsed < limit)) return 5;
        Id4Run r = id4_until(plan, start, limit);
        if (!id4_state_eq(r.state, safe.state) || r.elapsed != safe.elapsed || r.hits != safe.hits ||
            r.blocks != safe.blocks || r.certified != safe.certified || r.scalar != safe.scalar) return 6;
        emit(r);
        Id4Run first = id4_until_bounded(plan, start, limit, fuel);
        if (first.elapsed > limit) return 7;
        emit(first);
        emit(id4_until_bounded(plan, first.state, first.hits ? 0 : limit - first.elapsed, 65536));
    }
    id4_events_free(plan);
    return 0;
}
