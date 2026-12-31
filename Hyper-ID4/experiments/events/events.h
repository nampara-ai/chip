#ifndef ID4_EVENTS_H
#define ID4_EVENTS_H

#include "../../include/id4_state.h"

typedef struct {
    Id4State mask, value;
    uint8_t op_mask, op_value;
} Id4Watch;

typedef struct {
    Id4State state;
    uint64_t elapsed, hits, certified, scalar, blocks;
} Id4Run;

typedef struct Id4Events Id4Events;

typedef struct {
    unsigned levels, nodes, head;
    size_t bytes;
} Id4EventInfo;

Id4Events *id4_events_new(const Id4Rom *rom, const Id4Watch *watch, size_t count, unsigned nodes);
Id4EventInfo id4_events_info(const Id4Events *plan);
Id4Run id4_until(const Id4Events *plan, Id4State start, uint64_t limit);
Id4Run id4_until_bounded(const Id4Events *plan, Id4State start, uint64_t limit, uint64_t max_actions);
void id4_events_free(Id4Events *plan);

#endif
