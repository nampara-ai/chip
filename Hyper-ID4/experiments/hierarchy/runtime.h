#ifndef ID4_RUNTIME_H
#define ID4_RUNTIME_H

#include "../events/events.h"

typedef struct Id4Runtime Id4Runtime;

typedef enum { ID4_AUTO, ID4_STEP, ID4_COMPOSE } Id4Policy;

typedef struct {
    unsigned nodes, slots;
    Id4Policy policy;
} Id4Options;

typedef struct {
    uint64_t queries, cache_hits, evictions, builds, powers, bindings, failures;
    uint64_t stepped_calls, compiled_calls, certificates, bytes;
    unsigned levels, nodes;
} Id4Stats;

Id4Runtime *id4_runtime_new(const Id4Rom *rom, Id4Options options);
void id4_runtime_trim(Id4Runtime *runtime);
void id4_runtime_free(Id4Runtime *runtime);
Id4Stats id4_stats(const Id4Runtime *runtime);
bool id4_query(Id4Runtime *runtime, const Id4Watch *watches, size_t count, Id4State state,
               uint64_t limit, uint64_t actions, uint64_t uses, Id4Run *result);

#endif
