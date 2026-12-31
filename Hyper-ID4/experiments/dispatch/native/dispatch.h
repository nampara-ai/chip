#ifndef ID4_DISPATCH_H
#define ID4_DISPATCH_H

#include "../../fabric/fabric.h"

typedef struct Dispatch Dispatch;
typedef enum { DISPATCH_AUTO, DISPATCH_DENSE, DISPATCH_SPARSE } DispatchPolicy;
typedef struct {
    size_t devices, groups, watches, live_watches, links, live_links, candidates;
    uint64_t requests, dense_spans, sparse_spans, dense_ticks, sparse_ticks;
    uint64_t switches, prediction, dense_cost, sparse_cost;
    DispatchPolicy last;
    bool saturated;
} DispatchStats;

Dispatch *dispatch_compile(const Id4Rom *roms, const Device *devices, size_t count,
                           const Wire *links, size_t edges, DispatchPolicy policy);
bool dispatch_run(Dispatch *plan, Id4Port *ports, size_t count, uint64_t limit,
                  uint64_t window, Receipt *out);
DispatchStats dispatch_stats(const Dispatch *plan);
void dispatch_free(Dispatch *plan);

#endif
