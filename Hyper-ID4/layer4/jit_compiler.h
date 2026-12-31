#ifndef HYPER_ID4_JIT_COMPILER_H
#define HYPER_ID4_JIT_COMPILER_H

#include <stdbool.h>
#include <stdint.h>
#include "../include/id4_state.h"

typedef void (*Id4JitFn)(Id4State *state, uint64_t cycles);

typedef struct {
    void *dl_handle;
    Id4JitFn fn;
    char so_path[256];
    double compile_s;
    bool ready;
} Id4JitModule;


bool jit_compile_rom(Id4JitModule *mod, const Id4Rom *rom);
bool jit_compile_exact(Id4JitModule *mod, const Id4Rom *rom);
uint64_t jit_evaluated_cycles(const Id4JitModule *mod);
uint64_t jit_evaluated_rounds(const Id4JitModule *mod);
uint64_t jit_edge_rounds(const Id4JitModule *mod);
uint64_t jit_edge_cycles(const Id4JitModule *mod);
uint64_t jit_stream_bytes(const Id4JitModule *mod);
uint64_t jit_stream_build_ns(const Id4JitModule *mod);
uint64_t jit_stream_probes(const Id4JitModule *mod);
uint64_t jit_stream_history(const Id4JitModule *mod);
uint64_t jit_stream_kind(const Id4JitModule *mod);
bool jit_expect_queries(Id4JitModule *mod, uint64_t queries);
void jit_free(Id4JitModule *mod);

#endif
