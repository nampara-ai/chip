#ifndef ID4_PROJECTION_BRIDGE_H
#define ID4_PROJECTION_BRIDGE_H

#include "projection.h"
#include "../../dispatch/native/dispatch.h"

typedef bool (*Id4Prefix)(Id4State *,size_t,uint64_t *,size_t,uint64_t,Id4Projection *);
typedef struct {
    size_t devices, links;
    const uint8_t (*rom)[256];
    const Device *dev;
    const Wire *wires;
    Id4Prefix prefix;
} ProjectionImage;

typedef struct {
    bool accepted;
    Id4Projection block;
    Receipt tail;
    uint64_t elapsed, routed;
} ProjectionLog;

typedef struct ProjectedPlan ProjectedPlan;

ProjectedPlan *projected_new(const ProjectionImage *image);
void projected_free(ProjectedPlan *plan);
bool projected_run(ProjectedPlan *plan,Id4Port *ports,size_t count,uint64_t limit,
                   uint64_t window,ProjectionLog *out);

#endif
