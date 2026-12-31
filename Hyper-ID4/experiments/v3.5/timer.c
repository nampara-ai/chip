#define _GNU_SOURCE
#include <sched.h>
#include <stdlib.h>
#include <time.h>
#include "layer4/jit_compiler.h"

static uint64_t timestamp(void) {
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC_RAW, &t)) abort();
    return (uint64_t)t.tv_sec * UINT64_C(1000000000) + t.tv_nsec;
}

void control(Id4State *state, uint64_t n) {
    state->ram = n;
}

void batch(Id4JitFn fn, const uint64_t *requests, size_t n, Id4State *states, uint64_t *out) {
    out[0] = (uint64_t)sched_getcpu();
    out[1] = timestamp();
    for (size_t i = 0; i < n; ++i) {
        states[i] = id4_state_zero();
        fn(states+i, requests[i]);
    }
    out[2] = timestamp();
    out[3] = (uint64_t)sched_getcpu();
}
