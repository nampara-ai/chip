#ifndef ID4_PROJECTION_H
#define ID4_PROJECTION_H

#include "../../../include/id4_state.h"
#include <stddef.h>

typedef struct {
    uint64_t elapsed, compiled, folded;
    unsigned clocks, key_bits, history;
} Id4Projection;

#endif
