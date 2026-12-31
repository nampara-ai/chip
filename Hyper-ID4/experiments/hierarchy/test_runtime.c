#include <stdlib.h>
#include <stdio.h>
#include <inttypes.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

static unsigned serial, reject;
static unsigned failures;

static int inject(void) {
    if (++serial != reject) return 0;
    ++failures;
    return 1;
}

static void *try_malloc(size_t size) {
    return inject() ? NULL : malloc(size);
}

static void *try_calloc(size_t count, size_t size) {
    return inject() ? NULL : calloc(count,size);
}

static void *try_realloc(void *mem, size_t size) {
    return inject() ? NULL : realloc(mem,size);
}

#define malloc try_malloc
#define calloc try_calloc
#define realloc try_realloc
#include "runtime.c"
#undef malloc
#undef calloc
#undef realloc

static const uint8_t image[] = {0x91,0xa4,0xb0,0x11,0xc0,0xfd};
static Id4Rom rom;
static Id4Watch target(unsigned x) {
    return (Id4Watch){.op_mask=255,.op_value=0xc0,.mask.ram=15,.value.ram=x};
}

static uint64_t checked, certified;

static bool agrees(Id4Run a, Id4Run b) {
    return a.hits == b.hits && a.elapsed == b.elapsed && id4_state_eq(a.state,b.state);
}

static Id4Run verify(Id4Runtime *r, const Id4Watch *w, size_t count, Id4State s,
                     uint64_t limit, uint64_t fuel, uint64_t uses) {
    Id4Run got;
    CHECK(id4_query(r,w,count,s,limit,fuel,uses,&got));
    CHECK(got.elapsed <= limit && got.scalar <= got.elapsed && got.certified == got.elapsed-got.scalar);
    CHECK(got.blocks <= got.certified && got.scalar+got.blocks <= fuel && !!got.certified == !!got.blocks);
    CHECK(got.hits || got.elapsed == limit || got.scalar+got.blocks == fuel);
    Id4Run ref = direct(&rom,w,count,s,got.elapsed);
    CHECK(agrees(ref,got));
    ++checked;
    certified += got.certified;
    return got;
}

static void invalid(void) {
    id4_runtime_free(NULL);
    id4_runtime_trim(NULL);
    CHECK(id4_stats(NULL).bytes == 0);
    CHECK(!id4_runtime_new(NULL,(Id4Options){0}));
    CHECK(!id4_runtime_new(&rom,(Id4Options){.slots=65}));
    CHECK(!id4_runtime_new(&rom,(Id4Options){.nodes=(1U<<22)+1}));
    CHECK(!id4_runtime_new(&rom,(Id4Options){.policy=(Id4Policy)-1}));
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){0});
    CHECK(r);
    Id4State s = {0};
    Id4Watch w = {.mask.flags=16};
    Id4Run out = {.hits=37};
    CHECK(!id4_query(NULL,NULL,0,s,10,10,1,&out));
    CHECK(!id4_query(r,NULL,1,s,10,10,1,&out));
    CHECK(!id4_query(r,&w,1,s,10,10,1,&out));
    CHECK(!id4_query(r,&w,65,s,10,10,1,&out));
    CHECK(!id4_query(r,NULL,0,s,10,10,0,&out));
    CHECK(!id4_query(r,NULL,0,s,10,10,1,NULL));
    CHECK(!id4_query(r,NULL,0,(Id4State){.flags=16},10,10,1,&out));
    CHECK(out.hits == 37 && !id4_stats(r).queries);
    verify(r,NULL,0,s,0,UINT64_MAX,1);
    verify(r,NULL,0,s,UINT64_MAX,0,UINT64_MAX);
    CHECK(!id4_stats(r).builds);
    id4_runtime_free(r);
}

static void masks(void) {
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){.policy=ID4_COMPOSE,.slots=2});
    CHECK(r);
    Id4State z = {0};
    Id4Watch a[64];
    for (unsigned i = 0; i < 64; ++i) {
        a[i] = target(8);
        a[i].value.ram |= (uint64_t)i<<32;
        if (i != 63) {
            a[i].mask.regs = 15;
            a[i].value.regs = i&15;
        }
    }
    Id4Run first = verify(r,a,64,z,100,100,1);
    CHECK(first.elapsed == 33 && first.hits == UINT64_C(0x8100010001000100) && first.blocks);
    Id4Stats before = id4_stats(r);
    id4_runtime_trim(r);
    Id4Stats compacted = id4_stats(r);
    CHECK(compacted.bytes < before.bytes);
    Id4Watch b[] = {a[63],a[0],a[63]};
    CHECK(verify(r,b,3,z,100,100,1).hits == 5);
    CHECK(id4_stats(r).bytes == compacted.bytes && id4_stats(r).cache_hits == 1);
    Id4Watch other = target(7);
    CHECK(verify(r,&other,1,z,100,100,1).elapsed == 29);
    CHECK(id4_stats(r).bindings == 2 && id4_stats(r).builds == 1);
    verify(r,a,64,z,100,100,1);
    verify(r,NULL,0,z,100,100,1);
    CHECK(id4_stats(r).evictions == 1);
    unsigned hits = id4_stats(r).cache_hits;
    id4_runtime_trim(r);
    verify(r,a,64,z,100,100,1);
    CHECK(id4_stats(r).cache_hits == hits+1);
    verify(r,&other,1,z,100,100,1);
    CHECK(id4_stats(r).evictions == 2 && id4_stats(r).builds == 1);
    printf("trim_before=%" PRIu64 " trim_after=%" PRIu64 " normalization=pass\n",before.bytes,compacted.bytes);
    id4_runtime_free(r);
}

static unsigned allocation_sequence(unsigned fault) {
    serial = 0;
    reject = fault;
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){.policy=ID4_COMPOSE,.nodes=4096});
    if (!r) {
        CHECK(fault && fault <= 2);
        return serial;
    }
    for (unsigned i = 0; i < 4; ++i) {
        Id4Watch w = target(i ? 12-i : 7);
        verify(r,&w,1,id4_state_zero(),321,321,1);
        id4_runtime_trim(r);
        id4_runtime_trim(r);
    }
    id4_runtime_free(r);
    return serial;
}

static void adaptive(void) {
    const uint8_t spin[] = {0xf0};
    id4_rom_init(&rom,spin,1);
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){0});
    CHECK(r);
    Id4Watch never = {.op_mask=255,.op_value=0xc0};
    Id4Watch early = {.op_mask=255,.op_value=0xf0};
    Id4State z = {0};
    CHECK(verify(r,&early,1,z,UINT64_MAX,UINT64_MAX,UINT64_MAX).elapsed == 1);
    CHECK(!id4_stats(r).builds);
    verify(r,&never,1,z,1000000,UINT64_MAX,1);
    CHECK(!id4_stats(r).builds);
    Id4Run jumped = verify(r,&never,1,z,1000000,UINT64_MAX,512);
    CHECK(jumped.certified && id4_stats(r).builds == 1);
    unsigned levels = id4_stats(r).levels;
    CHECK(levels < 64);
    id4_runtime_trim(r);
    Id4Run all;
    CHECK(id4_query(r,&never,1,z,UINT64_MAX,500,UINT64_MAX,&all));
    CHECK(id4_stats(r).levels == 64 && all.elapsed == UINT64_MAX && !all.hits && all.blocks == 64);
    CHECK(id4_state_eq(z,all.state));
    CHECK(verify(r,&early,1,z,UINT64_MAX,100,1).elapsed == 1);
    id4_runtime_free(r);
    printf("forecast_levels=%u extended_levels=64\n",levels);
}

static void churn(void) {
    unsigned caps[] = {1,2,83,100,127,200,333,500,777,1024,1537,2048,3179,65536};
    uint64_t seed = 0, exhausted = 0;
    for (size_t k = 0; k < sizeof caps/sizeof *caps; ++k) {
        Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){.nodes=caps[k],.slots=3,.policy=ID4_COMPOSE});
        CHECK(r);
        for (unsigned i = 0; i < 800; ++i) {
            uint64_t x = id4_mix64(++seed);
            Id4State s = {.pc=i%6,.regs=i%7 ? 16 : 32,.flags=x&15,.ram=x};
            Id4Watch w[] = {target(i%17),target(x%16)};
            if (i%3 == 0) w[1].mask.pc = 255;
            if (i%4 == 0) w[0].mask.ram = x;
            if (i%10 == 0) id4_runtime_trim(r);
            verify(r,w,i%3,s,x&4095,(x>>30)&4095,1);
            CHECK(id4_stats(r).nodes <= caps[k]);
        }
        exhausted += id4_stats(r).failures;
        CHECK(id4_stats(r).builds <= 1);
        id4_runtime_free(r);
    }
    CHECK(exhausted);
    printf("churn=11200 capacity_failures=%" PRIu64 "\n",exhausted);
}

static void corruption(void) {
    Id4Runtime *r = id4_runtime_new(&rom,(Id4Options){.policy=ID4_COMPOSE});
    CHECK(r);
    Id4Watch w = target(8);
    Id4State z = {0};
    Id4Run expected = verify(r,&w,1,z,100,100,1);
    Binding *s = r->slots;
    CHECK(s->depth == 4);
    Ref saved = s->veto[3];
    s->veto[3] = 0;
    Id4Run q;
    CHECK(id4_query(r,&w,1,z,100,100,1,&q) && !agrees(q,expected));
    s->veto[3] = saved;
    r->core->levels[2].fixed ^= 1;
    CHECK(id4_query(r,&w,1,z,100,100,1,&q) && !agrees(q,expected));
    r->core->levels[2].fixed ^= 1;
    r->core->levels[2].state[2] = 0;
    CHECK(id4_query(r,&w,1,z,100,100,1,&q) && !agrees(q,expected));
    id4_runtime_free(r);
}

int main(void) {
    id4_rom_init(&rom,image,sizeof image);
    invalid();
    masks();
    unsigned sites = allocation_sequence(0);
    for (unsigned i = 1; i <= sites; ++i) allocation_sequence(i);
    CHECK(sites == failures);
    reject = 0;
    corruption();
    churn();
    adaptive();
    printf("checks=%" PRIu64 " certified=%" PRIu64 " allocation_faults=%u mutations=3\n",checked,certified,failures);
}
