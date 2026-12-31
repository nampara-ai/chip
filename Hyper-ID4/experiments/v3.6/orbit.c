#include <stdint.h>
#include <stdlib.h>

enum { size = 65536 };
static uint64_t cost[size+1];
static uint32_t bins[size+1][3];

static unsigned advance(uint32_t x, uint32_t v[3]) {
    const uint32_t step = 0x21221211;
    uint32_t y = x+step;
    unsigned k = ((y>>18)^(y>>30)) & 3;
    ++v[k > 2 ? 2 : k];
    return 71 - (k == 0) - __builtin_popcount((x^y^step) & 0x11111110U);
}

uint64_t initialize(void) {
    if (cost[size]) return cost[size];
    uint32_t x = 0, v[3] = {0};
    uint64_t t = 0;
    for (unsigned i = 1; i <= size; ++i) {
        for (unsigned k = 0; k < size; ++k) {
            t += advance(x,v);
            x += 0x21221211;
        }
        cost[i] = t;
        for (unsigned k = 0; k < 3; ++k) bins[i][k] = v[k];
    }
    if (x || v[0] != 1U<<30 || v[1] != 1U<<30 || v[2] != 1U<<31) abort();
    return t;
}

uint64_t locate(uint64_t budget, uint64_t out[3]) {
    uint64_t n = (budget / cost[size]) << 32;
    budget %= cost[size];
    unsigned i = 0, end = size;
    while (end-i > 1) {
        unsigned mid = (i+end)/2;
        if (cost[mid] <= budget) i = mid;
        else end = mid;
    }
    n += (uint64_t)i*size;
    budget -= cost[i];
    uint32_t x = (uint32_t)n*0x21221211;
    uint32_t v[3] = {bins[i][0],bins[i][1],bins[i][2]};
    for (;;) {
        unsigned t = advance(x,v);
        if (t > budget) break;
        budget -= t;
        x += 0x21221211;
        ++n;
    }
    uint32_t y = x+0x21221211;
    unsigned next = ((y>>18)^(y>>30)) & 3;
    --v[next > 2 ? 2 : next];
    unsigned k = ((x>>18)^(x>>30)) & 3;
    --v[k > 2 ? 2 : k];
    uint64_t ram = x-0x21221211U;
    for (unsigned j = 0; j < 3; ++j) ram |= (uint64_t)(v[j]&15) << (32+4*j);
    out[0] = ram;
    out[1] = budget;
    out[2] = x;
    return n;
}

uint64_t price(uint64_t n) {
    uint64_t t = (n>>32)*cost[size];
    unsigned i = ((uint32_t)n)/size;
    t += cost[i];
    uint32_t x = (i*size)*0x21221211, v[3] = {0};
    for (unsigned j = 0; j < n%size; ++j) {
        t += advance(x,v);
        x += 0x21221211;
    }
    return t;
}
