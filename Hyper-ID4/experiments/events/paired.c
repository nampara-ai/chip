#define _POSIX_C_SOURCE 200809L
#include "events.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define REQUIRE(e) do { if (!(e)) { fprintf(stderr,"failed line %d: %s\n",__LINE__,#e); exit(1); } } while (0)

static Id4Rom load(const char *hex) {
    uint8_t data[256];
    Id4Rom rom;
    REQUIRE(strlen(hex) <= 512 && !(strlen(hex)&1));
    for (size_t i = 0; i < strlen(hex)/2; ++i) REQUIRE(sscanf(hex+2*i,"%2hhx",data+i) == 1);
    id4_rom_init(&rom,data,strlen(hex)/2);
    return rom;
}

#ifdef WITNESS
int main(void) {
    char hex[513];
    while (scanf("%512s",hex) == 1) {
        Id4Rom rom = load(hex);
        Id4State s = id4_state_zero();
        for (unsigned i = 0; i < 1000002; ++i) s = id4_step_rom(s,&rom);
        unsigned op = rom.bytes[s.pc];
        s = id4_step_rom(s,&rom);
        printf("%u %" PRIu64 " %u %u %u\n",op,s.ram,s.regs,s.pc,s.flags);
    }
}
#else

typedef Id4Run (*Monitor)(Id4State,uint64_t,const Id4Watch *);
#include "specialized.h"

static uint64_t stamp(clockid_t clock) {
    struct timespec ts;
    REQUIRE(!clock_gettime(clock,&ts));
    return UINT64_C(1000000000)*ts.tv_sec+ts.tv_nsec;
}

static Id4Run results[65536];

static uint64_t sample(unsigned idx, unsigned method, const Id4Events *plan, Id4Run reference, unsigned n, bool publish) {
    Id4State initial = {.ram=idx == 17 ? UINT64_MAX : 0};
    Monitor volatile fn = monitors[idx];
    uint64_t limit = idx < 16 ? 1000003 : 100000000;
    uint64_t wall = stamp(CLOCK_MONOTONIC);
    uint64_t cpu = stamp(CLOCK_THREAD_CPUTIME_ID);
    for (unsigned k = 0; k < n; ++k)
        results[k] = method ? id4_until(plan,initial,limit) : fn(initial,limit,NULL);
    cpu = stamp(CLOCK_THREAD_CPUTIME_ID)-cpu;
    wall = stamp(CLOCK_MONOTONIC)-wall;
    for (unsigned k = 0; k < n; ++k) {
        REQUIRE(results[k].hits == reference.hits && results[k].elapsed == reference.elapsed);
        REQUIRE(id4_state_eq(results[k].state,reference.state));
    }
    if (publish) printf("%u %u %u %" PRIu64 " %" PRIu64 "\n",idx,method,n,cpu,wall);
    return cpu;
}

int main(void) {
    for (unsigned i = 0; i < sizeof monitors/sizeof *monitors; ++i) {
        char hex[513];
        Id4Run ref = {0};
        REQUIRE(scanf("%512s %" SCNu64 " %" SCNu64 " %" SCNu64 " %" SCNu16 " %" SCNu8 " %" SCNu8,
                      hex,&ref.elapsed,&ref.hits,&ref.state.ram,&ref.state.regs,&ref.state.pc,&ref.state.flags) == 7);
        Id4Rom rom = load(hex);
        Id4Events *plan = id4_events_new(&rom,watches+i,1,0);
        REQUIRE(plan);
        unsigned counts[2] = {1,1};
        for (unsigned m = 0; m < 2; ++m)
            while (sample(i,m,plan,ref,counts[m],false) < 2000000 && counts[m] < 65536)
                counts[m] *= 2;
        for (unsigned j = 0; j < 7; ++j) for (unsigned k = 0; k < 2; ++k) {
            unsigned m = k^(j&1);
            sample(i,m,plan,ref,counts[m],true);
        }
        fflush(stdout);
        id4_events_free(plan);
    }
}
#endif
