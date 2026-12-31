#ifndef ID4_FABRIC_H
#define ID4_FABRIC_H

#include "engine.h"
#include "../hierarchy/tree.h"

typedef struct {
    Id4Engine *engine;
    const Id4Watch *watch;
    size_t count;
    uint64_t publish;
} Device;

typedef enum { SOURCE_RAM, SOURCE_REG, SOURCE_FLAGS, SOURCE_PC } Payload;
typedef enum { WRITE_ADD, WRITE_XOR, WRITE_SET } WriteMode;
typedef struct {
    size_t source, target;
    uint64_t trigger;
    Payload field;
    uint8_t index, digit;
    int8_t scale, bias;
    WriteMode mode;
} Wire;

typedef struct Fabric Fabric;
typedef enum { FABRIC_SYNC, FABRIC_FLAT, FABRIC_GROUP, FABRIC_FOLD, FABRIC_ADAPT } Strategy;
typedef struct {
    uint64_t elapsed, signals, routed, queries, replays, scalar, certified, folded, native;
    bool saturated;
} Receipt;

Fabric *fabric_new(const Device *devices, size_t count, const Wire *wires, size_t links, Strategy strategy);
size_t fabric_groups(const Fabric *fabric);
bool fabric_run(Fabric *fabric, Id4Port *ports, size_t count, uint64_t limit, uint64_t window, Receipt *out);
void fabric_free(Fabric *fabric);

#endif
