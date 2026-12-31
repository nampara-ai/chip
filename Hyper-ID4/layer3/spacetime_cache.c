#define _POSIX_C_SOURCE 200809L
#include "spacetime_cache.h"
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

static inline uint64_t stcache_key_hash(uint64_t rom_hash, Id4State s, uint8_t k) {
    uint64_t h = id4_state_hash(s);
    h ^= id4_mix64(rom_hash ^ ((uint64_t)k * 0x517cc1b727220a95ULL));
    return id4_mix64(h);
}

static inline uint64_t slice_key_hash(uint64_t rom_hash, uint8_t pc, uint8_t k,
                                      uint16_t kregs, uint64_t kram, uint8_t kflags) {
    uint64_t h = id4_mix64(rom_hash ^ ((uint64_t)pc << 8) ^ k);
    h ^= id4_mix64(kram ^ ((uint64_t)kregs << 16) ^ kflags);
    return id4_mix64(h);
}

bool stcache_init(SpacetimeCache *c, size_t capacity_pow2) {
    if (!c || capacity_pow2 < 64 || (capacity_pow2 & (capacity_pow2 - 1)) != 0) return false;
    memset(c, 0, sizeof(*c));
    c->table = (StCacheEntry *)calloc(capacity_pow2, sizeof(StCacheEntry));
    c->slices = (SliceEntry *)calloc(SLICE_CAP, sizeof(SliceEntry));
    if (!c->table || !c->slices) {
        free(c->table);
        free(c->slices);
        c->table = NULL;
        c->slices = NULL;
        return false;
    }
    c->capacity = capacity_pow2;
    c->slice_cap = SLICE_CAP;
    return true;
}

void stcache_free(SpacetimeCache *c) {
    if (!c) return;
    free(c->table);
    free(c->slices);
    c->table = NULL;
    c->slices = NULL;
}

bool stcache_lookup(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State *out_exit) {
    if (!c || !c->table || k > STCACHE_MAX_K) return false;
    size_t mask = c->capacity - 1;
    size_t idx = (size_t)stcache_key_hash(rom_hash, entry, k) & mask;
    for (size_t probe = 0; probe < 16; probe++) {
        StCacheEntry *e = &c->table[(idx + probe) & mask];
        if (!e->occupied) {
            c->misses++;
            return false;
        }
        if (e->rom_hash == rom_hash && e->k == k && id4_state_eq(e->entry, entry)) {
            if (out_exit) *out_exit = e->exit;
            c->hits++;
            return true;
        }
    }
    c->misses++;
    return false;
}

bool stcache_lookup_max(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint64_t max_steps,
                        Id4State *out_exit, uint8_t *out_k) {
    if (!c || !c->table || max_steps == 0) return false;
    uint8_t top_k = c->max_k_seen;
    if (top_k > STCACHE_MAX_K) top_k = STCACHE_MAX_K;
    for (int k = (int)top_k; k >= 1; k--) {
        uint64_t steps = 1ULL << k;
        if (steps > max_steps) continue;
        Id4State candidate;
        if (stcache_lookup(c, rom_hash, entry, (uint8_t)k, &candidate)) {
            if (out_exit) *out_exit = candidate;
            if (out_k) *out_k = (uint8_t)k;
            c->dispatch_hits++;
            c->cycles_skipped += steps;
            return true;
        }
    }
    return false;
}

void stcache_insert(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k, Id4State exit_state) {
    if (!c || !c->table || k > STCACHE_MAX_K) return;
    size_t mask = c->capacity - 1;
    size_t idx = (size_t)stcache_key_hash(rom_hash, entry, k) & mask;
    for (size_t probe = 0; probe < 16; probe++) {
        StCacheEntry *e = &c->table[(idx + probe) & mask];
        if (!e->occupied) {
            e->rom_hash = rom_hash;
            e->entry = entry;
            e->exit = exit_state;
            e->k = k;
            e->occupied = 1;
            c->count++;
            if (k > c->max_k_seen) c->max_k_seen = k;
            return;
        }
        if (e->rom_hash == rom_hash && e->k == k && id4_state_eq(e->entry, entry)) {
            e->exit = exit_state;
            return;
        }
    }
    StCacheEntry *e = &c->table[idx];
    e->rom_hash = rom_hash;
    e->entry = entry;
    e->exit = exit_state;
    e->k = k;
    e->occupied = 1;
    if (k > c->max_k_seen) c->max_k_seen = k;
}

static void instr_rw_masks(uint8_t instr, uint16_t *r_reg, uint16_t *w_reg,
                           uint64_t *r_ram, uint64_t *w_ram,
                           uint8_t *r_flags, uint8_t *w_flags) {
    uint8_t op = (uint8_t)(instr >> 4);
    uint8_t x = (uint8_t)(instr & 0xFU);
    int d = (int)(x >> 2);
    int s = (int)(x & 3U);
    uint16_t dm = (uint16_t)(0xFU << (4 * d));
    uint16_t sm = (uint16_t)(0xFU << (4 * s));

    switch (op) {
        case 0: break;
        case 1: case 2:
            *r_reg |= dm | sm; *w_reg |= dm; *w_flags = 1; break;
        case 3: case 4: case 5:
            *r_reg |= dm | sm; *w_reg |= dm; *r_flags = 1; *w_flags = 1; break;
        case 6: case 7: case 8:
            *r_reg |= dm; *w_reg |= dm; *r_flags = 1; *w_flags = 1; break;
        case 9:
            *w_reg |= 0xFU; break;
        case 10:
            *r_reg |= sm; *w_reg |= dm; break;
        case 11:
            *r_ram |= (0xFULL << (4 * x)); *w_reg |= 0xFU; *r_flags = 1; *w_flags = 1; break;
        case 12:
            *r_reg |= 0xFU; *w_ram |= (0xFULL << (4 * x)); break;
        case 13: case 14:
            *r_flags = 1; break;
        case 15: break;
    }
}

void stcache_record_slice_trace(SpacetimeCache *c, const Id4Rom *rom, const Id4State *states, uint8_t k) {
    if (!c || !c->slices || !rom || !states || k < 2 || k > 8) return;
    uint32_t steps = 1U << k;
    uint16_t r_reg = 0, w_reg = 0;
    uint64_t r_ram = 0, w_ram = 0;
    uint8_t r_flags = 0, w_flags = 0;

    for (uint32_t i = 0; i < steps; i++) {
        uint8_t instr = rom->bytes[states[i].pc];
        uint16_t ir = 0, iw = 0;
        uint64_t mr = 0, mw = 0;
        uint8_t fr = 0, fw = 0;
        instr_rw_masks(instr, &ir, &iw, &mr, &mw, &fr, &fw);
        r_reg |= (uint16_t)(ir & ~w_reg);
        r_ram |= (mr & ~w_ram);
        if (fr && !w_flags) r_flags = 1;
        w_reg |= iw;
        w_ram |= mw;
        if (fw) w_flags = 1;
    }

    if (r_reg == 0xFFFFU && r_ram == ~0ULL) return;

    Id4State entry = states[0];
    Id4State exit_s = states[steps];
    uint16_t kregs = entry.regs & r_reg;
    uint64_t kram = entry.ram & r_ram;
    uint8_t kflags = r_flags ? entry.flags : 0;

    PcSliceProfile *prof = &c->pc_profiles[entry.pc];
    if (!prof->valid || k >= prof->k) {
        prof->valid = 1;
        prof->k = k;
        prof->reg_read_mask = r_reg;
        prof->reg_write_mask = w_reg;
        prof->ram_read_mask = r_ram;
        prof->ram_write_mask = w_ram;
        prof->flags_read = r_flags;
        prof->flags_written = w_flags;
    }

    size_t mask = c->slice_cap - 1;
    size_t idx = (size_t)slice_key_hash(rom->hash, entry.pc, k, kregs, kram, kflags) & mask;
    for (size_t probe = 0; probe < 8; probe++) {
        SliceEntry *se = &c->slices[(idx + probe) & mask];
        if (!se->occupied || (se->rom_hash == rom->hash && se->entry_pc == entry.pc && se->k == k &&
                              se->reg_read_mask == r_reg && se->ram_read_mask == r_ram && se->flags_read == r_flags &&
                              se->key_regs == kregs && se->key_ram == kram && se->key_flags == kflags)) {
            se->rom_hash = rom->hash;
            se->ram_read_mask = r_ram;
            se->ram_write_mask = w_ram;
            se->key_ram = kram;
            se->out_ram = exit_s.ram & w_ram;
            se->reg_read_mask = r_reg;
            se->reg_write_mask = w_reg;
            se->key_regs = kregs;
            se->out_regs = exit_s.regs & w_reg;
            se->entry_pc = entry.pc;
            se->exit_pc = exit_s.pc;
            se->flags_read = r_flags;
            se->flags_written = w_flags;
            se->key_flags = kflags;
            se->out_flags = exit_s.flags;
            se->k = k;
            se->occupied = 1;
            return;
        }
    }
}

bool stcache_lookup_slice(SpacetimeCache *c, uint64_t rom_hash, Id4State cur, uint64_t max_steps,
                          Id4State *out_exit, uint8_t *out_k) {
    if (!c || !c->slices) return false;
    const PcSliceProfile *prof = &c->pc_profiles[cur.pc];
    if (!prof->valid) return false;
    uint64_t steps = 1ULL << prof->k;
    if (steps > max_steps) return false;

    uint16_t kregs = cur.regs & prof->reg_read_mask;
    uint64_t kram = cur.ram & prof->ram_read_mask;
    uint8_t kflags = prof->flags_read ? cur.flags : 0;

    size_t mask = c->slice_cap - 1;
    size_t idx = (size_t)slice_key_hash(rom_hash, cur.pc, prof->k, kregs, kram, kflags) & mask;
    for (size_t probe = 0; probe < 8; probe++) {
        const SliceEntry *se = &c->slices[(idx + probe) & mask];
        if (!se->occupied) return false;
        if (se->rom_hash == rom_hash && se->entry_pc == cur.pc && se->k == prof->k &&
            se->reg_read_mask == prof->reg_read_mask && se->ram_read_mask == prof->ram_read_mask &&
            se->flags_read == prof->flags_read &&
            se->key_regs == kregs && se->key_ram == kram && se->key_flags == kflags) {
            Id4State res = cur;
            res.regs = (uint16_t)((cur.regs & ~se->reg_write_mask) | se->out_regs);
            res.ram = (cur.ram & ~se->ram_write_mask) | se->out_ram;
            res.pc = se->exit_pc;
            if (se->flags_written) res.flags = se->out_flags;
            if (out_exit) *out_exit = res;
            if (out_k) *out_k = se->k;
            c->slice_hits++;
            c->cycles_skipped += steps;
            return true;
        }
    }
    return false;
}

bool stcache_try_compose(SpacetimeCache *c, uint64_t rom_hash, Id4State entry, uint8_t k) {
    if (!c || k >= STCACHE_MAX_K) return false;
    Id4State mid, end;
    if (!stcache_lookup(c, rom_hash, entry, k, &mid)) return false;
    if (!stcache_lookup(c, rom_hash, mid, k, &end)) return false;
    stcache_insert(c, rom_hash, entry, (uint8_t)(k + 1), end);
    c->compositions++;
    return true;
}

enum {
    HEADER_BYTES = 17,
    STATE_BYTES = 12,
    KEY_BYTES = 8 + STATE_BYTES + 1,
    RECORD_BYTES = KEY_BYTES + STATE_BYTES,
    CHECKSUM_BYTES = 8
};

static void put_u64(uint8_t *p, uint64_t x) {
    for (int i = 0; i < 8; i++) p[i] = (uint8_t)(x >> (56 - 8 * i));
}

static uint64_t get_u64(const uint8_t *p) {
    uint64_t x = 0;
    for (int i = 0; i < 8; i++) x = (x << 8) | p[i];
    return x;
}

static void put_state(uint8_t *p, Id4State s) {
    put_u64(p, s.ram);
    p[8] = (uint8_t)(s.regs >> 8);
    p[9] = (uint8_t)s.regs;
    p[10] = s.pc;
    p[11] = s.flags;
}

static Id4State get_state(const uint8_t *p) {
    return (Id4State){get_u64(p), (uint16_t)((p[8] << 8) | p[9]), p[10], p[11]};
}

static uint64_t checksum(const uint8_t *data, size_t len) {
    uint64_t sum = 0xcbf29ce484222325ULL;
    for (size_t i = 0; i < len; i++) sum = (sum ^ data[i]) * 0x100000001b3ULL;
    return sum;
}

static int compare_keys(const void *a, const void *b) {
    return memcmp(a, b, KEY_BYTES);
}

static size_t file_size(const SpacetimeCache *c, uint64_t count) {
    if (count > c->capacity || count > (SIZE_MAX - HEADER_BYTES - CHECKSUM_BYTES) / RECORD_BYTES)
        return 0;
    return HEADER_BYTES + (size_t)count * RECORD_BYTES + CHECKSUM_BYTES;
}

static bool write_atomic(const char *path, const uint8_t *data, size_t len) {
    const char suffix[] = ".tmp.XXXXXX";
    size_t n = strlen(path);
    if (n > SIZE_MAX - sizeof suffix) return false;
    char *tmp = malloc(n + sizeof suffix);
    if (!tmp) return false;
    memcpy(tmp, path, n);
    memcpy(tmp + n, suffix, sizeof suffix);
    int fd = mkstemp(tmp);
    if (fd < 0) {
        free(tmp);
        return false;
    }
    FILE *fp = fdopen(fd, "wb");
    bool ok = false;
    if (fp) {
        ok = fwrite(data, 1, len, fp) == len && fflush(fp) == 0 && fsync(fd) == 0;
        if (fclose(fp) != 0) ok = false;
    } else {
        close(fd);
    }
    if (ok) ok = rename(tmp, path) == 0;
    if (!ok) unlink(tmp);
    free(tmp);
    return ok;
}

bool stcache_save(const SpacetimeCache *c, const char *path) {
    if (!c || !c->table || !path || !*path) return false;
    size_t len = file_size(c, c->count);
    if (!len) return false;
    uint8_t *data = malloc(len);
    if (!data) return false;
    put_u64(data, STCACHE_MAGIC);
    put_u64(data + 8, c->count);
    data[16] = 0;
    size_t count = 0;
    for (size_t i = 0; i < c->capacity; i++) {
        const StCacheEntry *e = &c->table[i];
        if (!e->occupied) continue;
        if (count >= c->count || e->k > STCACHE_MAX_K || e->entry.flags > 15 || e->exit.flags > 15) {
            free(data);
            return false;
        }
        uint8_t *p = data + HEADER_BYTES + count++ * RECORD_BYTES;
        put_u64(p, e->rom_hash);
        put_state(p + 8, e->entry);
        p[KEY_BYTES - 1] = e->k;
        put_state(p + KEY_BYTES, e->exit);
        if (e->k > data[16]) data[16] = e->k;
    }
    if (count != c->count) {
        free(data);
        return false;
    }
    qsort(data + HEADER_BYTES, count, RECORD_BYTES, compare_keys);
    put_u64(data + len - CHECKSUM_BYTES, checksum(data, len - CHECKSUM_BYTES));
    bool ok = write_atomic(path, data, len);
    free(data);
    return ok;
}

bool stcache_load(SpacetimeCache *c, const char *path) {
    if (!c || !c->table || !path || !*path) return false;
    FILE *fp = fopen(path, "rb");
    if (!fp) return false;
    uint8_t header[HEADER_BYTES];
    if (fread(header, 1, sizeof header, fp) != sizeof header ||
        get_u64(header) != STCACHE_MAGIC || header[16] > STCACHE_MAX_K) {
        fclose(fp);
        return false;
    }
    size_t len = file_size(c, get_u64(header + 8));
    uint8_t *data = len ? malloc(len) : NULL;
    if (!data) {
        fclose(fp);
        return false;
    }
    memcpy(data, header, sizeof header);
    size_t rest = len - HEADER_BYTES;
    bool ok = fread(data + HEADER_BYTES, 1, rest, fp) == rest && fgetc(fp) == EOF && !ferror(fp);
    if (fclose(fp) != 0) ok = false;
    const uint8_t *first = data + HEADER_BYTES;
    const uint8_t *end = data + len - CHECKSUM_BYTES;
    ok = ok && get_u64(end) == checksum(data, len - CHECKSUM_BYTES);
    uint8_t max_k = 0;
    for (const uint8_t *p = first; ok && p < end; p += RECORD_BYTES) {
        uint8_t k = p[KEY_BYTES - 1];
        if (k > max_k) max_k = k;
        ok = k <= STCACHE_MAX_K && p[KEY_BYTES - 2] <= 15 && p[RECORD_BYTES - 1] <= 15 &&
             (p == first || compare_keys(p - RECORD_BYTES, p) < 0);
    }
    ok = ok && max_k == header[16];
    if (ok) {
        for (const uint8_t *p = first; p < end; p += RECORD_BYTES) {
            stcache_insert(c, get_u64(p), get_state(p + 8), p[KEY_BYTES - 1], get_state(p + KEY_BYTES));
        }
    }
    free(data);
    return ok;
}
