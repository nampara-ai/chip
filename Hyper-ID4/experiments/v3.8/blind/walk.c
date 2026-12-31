#include <stdint.h>

void trace(const uint64_t *parameters, uint64_t clocks, uint64_t *output) {
    uint32_t x = parameters[0], y = parameters[1];
    uint32_t a = parameters[2], b = parameters[3];
    unsigned bit = parameters[4], field = parameters[5];
    unsigned dp = parameters[6], dz = parameters[7], high = parameters[8];
    unsigned nonlinear = parameters[9], split = parameters[10];
    uint32_t prev_x = 0, prev_y = 0;
    uint64_t rounds = 0;
    for (;;) {
        uint32_t parity = x ^ (split ? y : x >> 4);
        unsigned price = high - dp*((parity >> bit) & 1U) - dz*(((split ? y : x) & field) == 0);
        if (price > clocks || !price) break;
        ++rounds;
        clocks -= price;
        prev_x = x;
        prev_y = y;
        uint32_t feedback = (x & 1U) ^ ((x >> 4) & (x >> 8) & nonlinear);
        x = (x >> 1) ^ (feedback * a);
        y = (y >> 1) ^ ((y & 1U) * b);
    }
    output[0] = prev_x;
    output[1] = prev_y;
    output[2] = x;
    output[3] = y;
    output[4] = rounds;
    output[5] = clocks;
}
