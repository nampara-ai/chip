#ifndef HYPER_ID4_SPACETIME_CACHE_H
#define HYPER_ID4_SPACETIME_CACHE_H

#include <stdbool.h>
#include <stdint.h>
#include "../include/id4_state.h"

#define STCACHE_MAGIC 0x4849443453544333ULL
#define STCACHE_MAX_K 60
#define SLICE_CAP 65536

typedef struct {
    uint64_t rom_hash;
    Id4State entry;
    Id4State exit;
    uint8_t k;
    uint8_t occupied;
} StCacheEntry;


typedef struct {
    uint64_t rom_hash;
    uint64_t ram_read_mask;
    uint64_t ram_write_mask;
    uint64_t key_ram;
    uint64_t out_ram;
    uint16_t reg_read_mask;
    uint16_t reg_write_mask;
    uint16_t key_regs;
    uint16_t out_regs;
    uint8_t entry_pc;
    uint8_t exit_pc;
    uint8_t flags_read;
    uint8_t flags_written;
    uint8_t key_flags;
    uint8_t out_flags;
    uint8_t k;
    uint8_t occupied;
} SliceEntry;

typedef struct {
    uint8_t valid;
    uint8_t k;
    uint16_t reg_read_mask;
    uint16_t reg_write_mask;
    uint64_t ram_read_mask;
    uint64_t ram_write_mask;
    uint8_t flags_read;
    uint8_t flags_written;
} PcSliceProfile;

typedef struct {
    StCacheEntry *table;
    size_t capacity;
    size_t count;
    SliceEntry *slices;
    size_t slice_cap;
    PcSliceProfile pc_profiles[256];
    uint8_t max_k_seen;
    uint64_t hits;
    uint64_t dispatch_hits;
    uint64_t slice_hits;
    uint64_t misses;
    uint64_t compositions;
    uint64_t cycles_skipped;
} SpacetimeCache;

bool stcache_init(SpacetimeCache *c, size_t capacity_pow2);
void stcache_free(SpacetimeCache *c);

bool stcache_lookup(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State *out_exit);
bool stcache_lookup_max(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint64_t max_steps,
                        Id4State *out_exit, uint8_t *out_k);
void stcache_insert(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State exit_state);


void stcache_record_slice_trace(SpacetimeCache *c, const Id4Rom *rom, const Id4State *states, uint8_t k);
bool stcache_lookup_slice(SpacetimeCache *c, uint64_t rom_hash, Id4State cur, uint64_t max_steps,
                          Id4State *out_exit, uint8_t *out_k);


bool stcache_try_compose(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k);

bool stcache_save(const SpacetimeCache *c, const char *path);
bool stcache_load(SpacetimeCache *c, const char *path);

#endif
