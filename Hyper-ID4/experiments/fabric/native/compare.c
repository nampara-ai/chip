#define _POSIX_C_SOURCE 200809L
#include "engine.c"
#include <inttypes.h>
#include <stdio.h>
#include <time.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"comparison failure %d: %s\n",__LINE__,#x); exit(1); } } while (0)

typedef struct {
    Id4State initial, final;
    uint64_t limit, elapsed, hits, batch;
} Case;

#include "cases.h"

enum { DIRECT, REGISTER, ADAPTIVE, BUNDLE, PRIOR, METHODS };

typedef struct {
    Id4Engine *engine;
    Id4Runtime *runtime;
} Entry;

static uint64_t now(clockid_t c) {
    struct timespec ts;
    CHECK(!clock_gettime(c,&ts));
    return (uint64_t)ts.tv_sec*1000000000+ts.tv_nsec;
}

static void validate(const Image *a, Id4Rom rom, uint64_t *seed) {
    Id4Engine *e = engine_new(&rom,ENGINE_NATIVE);
    CHECK(e);
    for (unsigned j = 0; j < 128; ++j) {
        uint64_t v = id4_mix64(++*seed);
        Id4State s = {v,v>>16,j%5 ? 0 : v>>32,v&15};
        uint64_t limit = 1+(v&2047);
        Id4Watch w = a->watch;
        if (j%4 == 1) w.op_value ^= 1;
        Id4Run q, r = scalar(e,&w,1,s,limit);
        CHECK(engine_query(e,&w,1,s,limit,1,&q));
        CHECK((e->call != NULL) == (j%4 != 1));
        CHECK(q.elapsed == r.elapsed && q.hits == r.hits && id4_state_eq(q.state,r.state));
        CHECK(!q.blocks && !q.certified && q.scalar == q.elapsed);
    }
    engine_free(e);
    rom.bytes[255] ^= 255;
    e = engine_new(&rom,ENGINE_NATIVE);
    Id4Run q;
    CHECK(e && engine_query(e,&a->watch,1,(Id4State){0},1,1,&q) && !e->call);
    engine_free(e);
}

static Id4Run answer[65536];

static void batch(size_t i, unsigned round, unsigned mode, Entry *entry, const Id4Rom *rom) {
    const Image *a = images+i;
    Routine volatile fn = a->call;
    Case c = cases[i];
    uint64_t n = round ? c.batch : 1;
    CHECK(n && n <= 65536);
    uint64_t cpu = now(CLOCK_THREAD_CPUTIME_ID), wall = now(CLOCK_MONOTONIC);
    if (!round) {
        if (mode == PRIOR) {
            entry->runtime = id4_runtime_new(rom,(Id4Options){0});
            CHECK(entry->runtime);
        } else if (mode != DIRECT) {
            entry->engine = engine_new(rom,mode == REGISTER ? ENGINE_NATIVE : ENGINE_AUTO);
            CHECK(entry->engine);
            entry->engine->generic = mode != BUNDLE;
        }
    }
    for (uint64_t j = 0; j < n; ++j) {
        if (mode == DIRECT) answer[j] = fn(c.initial,c.limit);
        else if (mode == PRIOR) {
            CHECK(id4_query(entry->runtime,&a->watch,1,c.initial,c.limit,UINT64_MAX,1,answer+j));
        } else CHECK(engine_query(entry->engine,&a->watch,1,c.initial,c.limit,1,answer+j));
    }
    wall = now(CLOCK_MONOTONIC)-wall;
    cpu = now(CLOCK_THREAD_CPUTIME_ID)-cpu;
    uint64_t cert = 0, blocks = 0;
    for (uint64_t j = 0; j < n; ++j) {
        Id4Run r = answer[j];
        CHECK(r.elapsed == c.elapsed && r.hits == c.hits && id4_state_eq(r.state,c.final));
        CHECK(r.elapsed == r.scalar+r.certified && r.blocks <= r.certified);
        cert += r.certified;
        blocks += r.blocks;
    }
    EngineStats s = engine_stats(entry->engine);
    if (mode == PRIOR) {
        Id4Stats p = id4_stats(entry->runtime);
        s.bytes = p.bytes;
        s.builds = p.builds;
    }
    if (mode == BUNDLE) CHECK(entry->engine->call == a->call);
    if (mode == REGISTER || mode == ADAPTIVE) CHECK(!entry->engine->call);
    uint64_t row[] = {i,round,mode,n,wall,cpu,cert,blocks,s.native_clocks,s.scalar_clocks,
                      s.certified_clocks,s.builds,s.bytes};
    for (size_t j = 0; j < sizeof row/sizeof *row; ++j) printf("%"PRIu64" ",row[j]);
    puts("");
}

int main(int argc, char **argv) {
    CHECK(argc == 2 && strlen(argv[1]) == 16 && strspn(argv[1],"0123456789abcdefABCDEF") == 16);
    uint64_t seed = strtoull(argv[1],NULL,16);
    CHECK(sizeof images/sizeof *images == sizeof cases/sizeof *cases);
    for (size_t i = 0; i < sizeof cases/sizeof *cases; ++i) {
        Id4Rom rom;
        id4_rom_init(&rom,images[i].bytes,256);
        validate(images+i,rom,&seed);
        Entry entries[METHODS] = {0};
        for (unsigned round = 0; round < 6; ++round) for (unsigned m = 0; m < METHODS; ++m) {
            unsigned mode = (i+round+m)%METHODS;
            batch(i,round,mode,entries+mode,&rom);
        }
        for (unsigned m = 0; m < METHODS; ++m) {
            engine_free(entries[m].engine);
            id4_runtime_free(entries[m].runtime);
        }
        fflush(stdout);
    }
}
