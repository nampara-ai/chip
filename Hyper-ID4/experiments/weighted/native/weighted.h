#ifndef WEIGHTED_PREFIX_H
#define WEIGHTED_PREFIX_H
#include "../../../include/id4_state.h"

typedef struct {
    Id4State guard,patch,read,write;
    uint64_t clocks,rounds;
    int32_t left,right;
} WRule;

typedef struct {
    const uint8_t *rom;
    const WRule *nodes;
    size_t size;
    uint8_t phase;
} WImage;

bool weighted_verify(const WImage *image);
bool weighted_prefix(const WImage *verified,Id4State input,uint64_t deadline,Id4State *out);
#endif
