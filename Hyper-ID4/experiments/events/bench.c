#define _POSIX_C_SOURCE 200809L
#include "events.h"
#include "../../layer4/jit_compiler.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define REQUIRE(e) do { if (!(e)) { fprintf(stderr,"failed line %d: %s\n",__LINE__,#e); exit(1); } } while (0)
enum { SCALAR, MONITOR, EVENTS, NATIVE, EXACT, METHODS, SAMPLES=5, CAP=8192 };
typedef Id4Run (*Monitor)(Id4State,uint64_t,const Id4Watch *);
typedef struct {
    Id4Rom rom;
    Id4State start;
    uint64_t limit;
    Id4Watch watch[64];
    Id4Run expected;
    Monitor monitor;
    Id4Events *plan;
    Id4JitModule jit[2];
} Trial;

static uint64_t now(void) {
    struct timespec ts;
    REQUIRE(!clock_gettime(CLOCK_MONOTONIC,&ts));
    return UINT64_C(1000000000)*ts.tv_sec+ts.tv_nsec;
}

static inline bool match(Id4State s, uint8_t op, const Id4Watch *w) {
    return !((op^w->op_value)&w->op_mask) &&
           !((s.pc^w->value.pc)&w->mask.pc) && !((s.flags^w->value.flags)&w->mask.flags) &&
           !((s.regs^w->value.regs)&w->mask.regs) && !((s.ram^w->value.ram)&w->mask.ram);
}

static Id4Run walk(const Trial *t) {
    Id4Run r = {.state=t->start};
    while (r.elapsed < t->limit) {
        uint8_t op = t->rom.bytes[r.state.pc];
        r.state = id4_step(r.state,op);
        ++r.elapsed;
        if (match(r.state,op,t->watch)) {
            r.hits = 1;
            break;
        }
    }
    return r;
}

#include "monitors.h"

static Id4Run answers[CAP];

static uint64_t measure(const Trial *t, unsigned method, unsigned runs) {
    uint64_t start = now();
    for (unsigned i = 0; i < runs; ++i) {
        switch (method) {
            case SCALAR: answers[i] = walk(t); break;
            case MONITOR: answers[i] = t->monitor(t->start,t->limit,t->watch); break;
            case EVENTS: answers[i] = id4_until(t->plan,t->start,t->limit); break;
            default:
                answers[i].state = t->start;
                t->jit[method-NATIVE].fn(&answers[i].state,t->expected.elapsed);
        }
    }
    uint64_t dt = now()-start;
    for (unsigned i = 0; i < runs; ++i) {
        Id4Run r = answers[i];
        REQUIRE(id4_state_eq(r.state,t->expected.state));
        if (method <= EVENTS) REQUIRE(r.elapsed == t->expected.elapsed && r.hits == t->expected.hits);
        if (method == EVENTS) {
            REQUIRE(r.certified <= r.elapsed && r.scalar == r.elapsed-r.certified);
            REQUIRE(r.blocks <= r.certified && !!r.blocks == !!r.certified);
        }
    }
    return dt;
}

static void bench(unsigned index, unsigned mode, const char *hex) {
    Trial t = {.monitor=monitors[index],.limit=1000003};
    size_t len = strlen(hex)/2;
    REQUIRE(len <= 256);
    uint8_t codes[256];
    for (size_t i = 0; i < len; ++i) REQUIRE(sscanf(hex+2*i,"%2hhx",codes+i) == 1);
    id4_rom_init(&t.rom,codes,len);
    unsigned count = 1;
    if (!mode) {
        Id4State s = t.start;
        for (uint64_t i = 1; i < t.limit; ++i) s = id4_step_rom(s,&t.rom);
        t.watch[0] = (Id4Watch){.op_mask=255,.op_value=t.rom.bytes[s.pc],
            .mask={UINT64_MAX,UINT16_MAX,255,15},.value=id4_step_rom(s,&t.rom)};
    } else if (mode <= 2) {
        t.limit = 100000000;
        t.start.ram = mode == 1 ? 0 : UINT64_MAX;
        t.watch[0] = (Id4Watch){.op_mask=255,.op_value=0xc6};
    } else {
        t.start = (Id4State){UINT64_C(1)<<62,0x1000,77,3};
        t.limit = UINT64_MAX;
        count = 64;
        for (unsigned i = 0; i < count; ++i) {
            uint64_t ram = 0;
            for (unsigned j = 0; j < 6; ++j) if ((i>>j)&1) ram |= UINT64_C(15)<<(4*j);
            t.watch[i] = (Id4Watch){.op_mask=255,.op_value=0xcf,.mask={ram,15,255,0},.value={0,8,80,0}};
        }
        t.expected = (Id4Run){.elapsed=UINT64_MAX,.hits=UINT64_MAX,.state={UINT64_C(1)<<63,0x1008,80,12}};
    }
    if (mode < 3) t.expected = walk(&t);
    uint64_t builds[METHODS] = {0}, first[METHODS] = {0}, timed[METHODS][SAMPLES] = {{0}};
    unsigned batch[METHODS] = {0};
    Id4Run result = {0};
    for (unsigned m = 0; m < METHODS; ++m) {
        if (mode == 3 && m != EVENTS && m != EXACT) continue;
        uint64_t a = now();
        if (m == EVENTS) {
            t.plan = id4_events_new(&t.rom,t.watch,count,0);
            REQUIRE(t.plan);
        } else if (m == NATIVE) REQUIRE(jit_compile_rom(t.jit,&t.rom));
        else if (m == EXACT) REQUIRE(jit_compile_exact(t.jit+1,&t.rom));
        if (m >= EVENTS) builds[m] = now()-a;
        first[m] = measure(&t,m,1);
        if (m == EVENTS) result = answers[0];
        unsigned n = 2000000/(1+first[m]);
        batch[m] = n > CAP ? CAP : n ? n : 1;
    }
    for (unsigned pass = 0; pass < SAMPLES; ++pass) for (unsigned j = 0; j < METHODS; ++j) {
        unsigned m = pass&1 ? METHODS-1-j : j;
        if (batch[m]) timed[m][pass] = measure(&t,m,batch[m]);
    }
    REQUIRE(!jit_evaluated_cycles(t.jit));
    Id4EventInfo info = id4_events_info(t.plan);
    printf("%" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64
           " %u %u %u %u %u %zu %" PRIu64 "\n",result.elapsed,result.hits,result.certified,
           result.scalar,result.blocks,result.state.ram,result.state.regs,result.state.pc,result.state.flags,
           info.levels,info.nodes,info.bytes,jit_evaluated_cycles(t.jit+1));
    for (unsigned m = 0; m < METHODS; ++m) {
        printf("%" PRIu64 " %" PRIu64 " %u",builds[m],first[m],batch[m]);
        for (unsigned k = 0; k < SAMPLES; ++k) printf(" %" PRIu64,timed[m][k]);
        puts("");
    }
    fflush(stdout);
    jit_free(t.jit);
    jit_free(t.jit+1);
    id4_events_free(t.plan);
}

int main(void) {
    char hex[513];
    unsigned index, mode;
    while (scanf("%u %u %512s",&index,&mode,hex) == 3) {
        REQUIRE(index < sizeof monitors/sizeof *monitors && mode <= 3);
        bench(index,mode,hex);
    }
}
