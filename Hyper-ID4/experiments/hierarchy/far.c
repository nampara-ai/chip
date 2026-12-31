#include "runtime.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"failed %d: %s\n",__LINE__,#x); exit(1); } } while (0)

static uint64_t number(void) {
    uint64_t x;
    CHECK(scanf("%" SCNu64,&x) == 1);
    return x;
}

static Id4State state(void) {
    Id4State s;
    s.pc = number();
    s.regs = number();
    s.flags = number();
    s.ram = number();
    return s;
}

static void emit(Id4Run r) {
    printf("%d %d %d %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " ",
           r.state.pc,r.state.regs,r.state.flags,r.state.ram,r.elapsed,r.hits,r.certified,r.scalar,r.blocks);
}

int main(void) {
    unsigned n = number();
    uint8_t bytes[256];
    CHECK(n <= 256);
    for (unsigned i = 0; i < n; ++i) bytes[i] = number();
    Id4Rom rom;
    id4_rom_init(&rom,bytes,n);
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){.slots=2,.policy=number()});
    CHECK(r);
    uint64_t sets = number();
    for (uint64_t k = 0; k < sets; ++k) {
        Id4Watch w[64];
        unsigned count = number();
        CHECK(count <= 64);
        for (unsigned i = 0; i < count; ++i) {
            w[i].mask = state();
            w[i].value = state();
            w[i].op_mask = number();
            w[i].op_value = number();
        }
        unsigned runs = number();
        for (unsigned i = 0; i < runs; ++i) {
            Id4State start = state();
            uint64_t limit = number();
            uint64_t fuel = number();
            Id4Run a, b, c;
            CHECK(id4_query(r,w,count,start,limit,65536,1,&a));
            CHECK(a.elapsed == limit || a.hits);
            CHECK(id4_query(r,w,count,start,limit,fuel,1,&b));
            CHECK(b.elapsed <= a.elapsed);
            CHECK(id4_query(r,w,count,b.state,b.hits ? 0 : limit-b.elapsed,65536,1,&c));
            emit(a);
            emit(b);
            emit(c);
            putchar('\n');
        }
    }
    Id4Stats s = id4_stats(r);
    printf("%" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %u\n",
           s.queries,s.cache_hits,s.evictions,s.builds,s.powers,s.bindings,s.certificates,s.failures,s.nodes);
    id4_runtime_free(r);
}
