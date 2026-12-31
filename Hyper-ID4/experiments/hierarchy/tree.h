#ifndef ID4_TREE_H
#define ID4_TREE_H

#include "runtime.h"

typedef struct {
    size_t source, target;
    uint64_t trigger;
    uint8_t digit;
    int8_t delta;
} Id4Link;

typedef struct Id4Unit Id4Unit;

struct Id4Unit {
    Id4Runtime *runtime;
    const Id4Watch *watch;
    size_t count;
    const Id4Unit *children;
    size_t arity;
    const Id4Link *links;
    size_t routes;
    uint64_t forward;
    bool fold;
};

typedef struct {
    Id4State state;
    uint64_t hits;
} Id4Port;

typedef struct {
    uint64_t elapsed, signals, routes, committed_queries;
    uint64_t queries, replays, windows, scalar, certified, folds, folded;
    bool saturated;
} Id4TreeRun;

bool id4_tree_until(const Id4Unit *root, Id4Port *ports, size_t count, uint64_t limit,
                    uint64_t window, Id4TreeRun *result);

#endif
