#include "group.h"
#include <stdlib.h>

bool id4_group_until(Id4Actor *actors, size_t count, uint64_t limit, uint64_t max_window, Id4Group *result) {
    if (!actors || !count || !max_window || !result || count > SIZE_MAX / sizeof(Id4Run)) return false;
    for (size_t i = 0; i < count; ++i)
        if (!actors[i].plan || actors[i].state.flags > 15) return false;
    Id4Run *trial = limit ? malloc(count * sizeof *trial) : NULL;
    if (limit && !trial) return false;
    Id4Group group = {0};
    for (size_t i = 0; i < count; ++i)
        actors[i] = (Id4Actor){.plan = actors[i].plan, .state = actors[i].state};
    while (group.elapsed < limit && !group.hit_actors) {
        uint64_t span = limit - group.elapsed;
        if (span > max_window) span = max_window;
        ++group.windows;
        for (size_t i = 0; i < count; ++i) {
            trial[i] = id4_until(actors[i].plan, actors[i].state, span);
            span = trial[i].elapsed;
        }
        for (size_t i = 0; i < count; ++i) {
            Id4Actor *a = &actors[i];
            if (trial[i].elapsed > span) {
                a->discarded_certified = trial[i].certified;
                a->discarded_scalar = trial[i].scalar;
                a->overrun = trial[i].elapsed - span;
                trial[i] = id4_until(a->plan, a->state, span);
            }
            a->state = trial[i].state;
            a->hits = trial[i].hits;
            a->certified += trial[i].certified;
            a->scalar += trial[i].scalar;
            group.hit_actors += a->hits != 0;
        }
        group.elapsed += span;
    }
    free(trial);
    *result = group;
    return true;
}
