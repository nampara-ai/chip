#ifndef ID4_GROUP_H
#define ID4_GROUP_H

#include "events.h"

typedef struct {
    const Id4Events *plan;
    Id4State state;
    uint64_t hits, certified, scalar;
    uint64_t discarded_certified, discarded_scalar, overrun;
} Id4Actor;

typedef struct {
    uint64_t elapsed, windows;
    size_t hit_actors;
} Id4Group;

bool id4_group_until(Id4Actor *actors, size_t count, uint64_t limit, uint64_t max_window, Id4Group *result);

#endif
