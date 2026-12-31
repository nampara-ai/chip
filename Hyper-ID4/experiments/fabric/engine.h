#ifndef ID4_FABRIC_ENGINE_H
#define ID4_FABRIC_ENGINE_H

#include "../hierarchy/runtime.h"

typedef struct Id4Engine Id4Engine;
typedef enum { ENGINE_AUTO, ENGINE_SCALAR, ENGINE_NATIVE, ENGINE_EXACT } EnginePolicy;
typedef struct {
    uint64_t calls, native_calls, native_clocks, scalar_clocks, certified_clocks, builds, bytes;
} EngineStats;

Id4Engine *engine_new(const Id4Rom *rom, EnginePolicy policy);
void engine_free(Id4Engine *engine);
EngineStats engine_stats(const Id4Engine *engine);
uint64_t engine_native_clocks(const Id4Engine *engine);
bool engine_query(Id4Engine *engine, const Id4Watch *watch, size_t count, Id4State state,
                  uint64_t limit, uint64_t uses, Id4Run *result);

#endif
