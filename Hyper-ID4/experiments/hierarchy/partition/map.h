#ifndef ID4_MAP_H
#define ID4_MAP_H

#include "../tree.h"

typedef struct Id4Partition Id4Partition;

Id4Partition *id4_partition_new(const Id4Unit *flat, bool fold);
size_t id4_partition_count(const Id4Partition *p);
bool id4_partition_until(const Id4Partition *p, Id4Port *ports, size_t count,
                         uint64_t limit, uint64_t window, Id4TreeRun *result);
void id4_partition_free(Id4Partition *p);

#endif
