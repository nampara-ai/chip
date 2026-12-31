#include "../fabric.h"
#include <stdio.h>
#include <stdlib.h>
#include <inttypes.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d %s\n",__LINE__,#x); exit(1); } } while (0)

static void controls(Id4Engine *e) {
    Id4Watch w = {0};
    Device d = {e,&w,1,1};
    Wire l = {0,0,1,SOURCE_REG,3,15,-128,127,WRITE_SET};
    CHECK(!fabric_new(NULL,1,&l,1,FABRIC_FOLD));
    CHECK(!fabric_new(&d,0,&l,1,FABRIC_FOLD));
    CHECK(!fabric_new(&d,SIZE_MAX,&l,1,FABRIC_FOLD));
    CHECK(!fabric_new(&d,1,&l,SIZE_MAX,FABRIC_FOLD));
    CHECK(!fabric_new(&d,1,NULL,1,FABRIC_FOLD));
    CHECK(!fabric_new(&d,1,&l,1,(Strategy)-1));
    CHECK(!fabric_groups(NULL));
    fabric_free(NULL);
#define BAD(a,x,y) do { a = x; CHECK(!fabric_new(&d,1,&l,1,FABRIC_FLAT)); a = y; } while (0)
    BAD(d.engine,NULL,e);
    BAD(d.watch,NULL,&w);
    BAD(d.count,65,1);
    BAD(w.mask.flags,16,0);
    BAD(l.target,1,0);
    BAD(l.source,1,0);
    BAD(l.trigger,0,1);
    BAD(l.field,(Payload)5,SOURCE_REG);
    BAD(l.index,4,0);
    BAD(l.mode,(WriteMode)-1,WRITE_ADD);
    BAD(l.digit,16,15);
    l.field = SOURCE_PC;
    BAD(l.index,2,0);
    l.field = SOURCE_FLAGS;
    BAD(l.index,1,0);
    l.field = SOURCE_RAM;
    BAD(l.index,16,0);
#undef BAD
    Fabric *f = fabric_new(&d,1,&l,1,FABRIC_GROUP);
    Id4Port p = {.state.flags=17,.hits=5};
    Receipt r = {.elapsed=6};
    CHECK(f && !fabric_run(f,&p,1,1,1,&r));
    CHECK(!fabric_run(NULL,&p,1,1,1,&r));
    CHECK(!fabric_run(f,&p,1,1,0,&r));
    CHECK(!fabric_run(f,&p,0,1,1,&r));
    CHECK(!fabric_run(f,NULL,1,1,1,&r));
    CHECK(!fabric_run(f,&p,1,1,1,NULL));
    CHECK(r.elapsed == 6 && p.hits == 5 && p.state.flags == 17);
    p.state.flags = 0;
    CHECK(fabric_run(f,&p,1,0,1,&r));
    CHECK(!p.hits && !r.elapsed && !r.queries && !r.routed);
    fabric_free(f);
}

static void collision(Id4Engine *e) {
    Id4Watch w[64] = {0};
    uint64_t high = UINT64_C(1)<<63;
    Device d[] = {{e,w,64,high},{e,w,1,0},{e,w,1,1}};
    Wire links[] = {
        {0,1,high,SOURCE_RAM,0,0,3,-1,WRITE_ADD},
        {1,1,1,SOURCE_FLAGS,0,0,2,3,WRITE_SET},
        {2,1,1,SOURCE_REG,3,0,1,1,WRITE_XOR},
        {2,1,1,SOURCE_RAM,0,0,-2,5,WRITE_SET},
        {1,0,1,SOURCE_RAM,0,0,1,0,WRITE_SET},
        {0,2,high|1,SOURCE_PC,1,0,1,0,WRITE_ADD},
        {0,1,high,SOURCE_FLAGS,0,0,1,0,WRITE_XOR}
    };
    for (int mode = 0; mode <= FABRIC_ADAPT; ++mode) {
        Fabric *f = fabric_new(d,3,links,7,mode);
        CHECK(f && fabric_groups(f) == 1);
        for (unsigned i = 0; i < 4096; ++i) {
            unsigned a = i%16, b = (i/16)%16, c = i/256;
            Id4Port p[] = {{.state={a,0,0,5}},{.state={b,0,0,3}},{.state={c,c<<12,0,1}}};
            Receipt r;
            CHECK(fabric_run(f,p,3,1,1,&r) && r.routed == 7 && r.signals == 2 && r.elapsed == 1);
            CHECK(p[0].hits == high && !p[1].hits && p[2].hits == 1);
            CHECK(p[0].state.ram == b && p[2].state.ram == c);
            CHECK(p[1].state.ram == ((((5-2*c)^(c+1)^5)+3*a-1)&15));
        }
        fabric_free(f);
    }
}

static void distant(Id4Engine *e) {
    Id4Watch any = {0};
    Device d[] = {{e,&any,1,0},{e,&any,1,0}};
    Wire links[] = {
        {1,0,1,SOURCE_RAM,0,0,1,0,WRITE_ADD},
        {1,1,1,SOURCE_RAM,0,0,0,1,WRITE_ADD}
    };
    Fabric *f = fabric_new(d,2,links,2,FABRIC_ADAPT);
    CHECK(f && fabric_groups(f) == 1);
    for (unsigned i = 0; i <= 256; ++i) {
        uint64_t t = i == 256 ? UINT64_MAX : i ? (UINT64_C(1)<<60)+i : 256;
        Id4Port p[] = {{.state.ram=7},{.state.ram=3}};
        Receipt r;
        CHECK(fabric_run(f,p,2,t,UINT64_MAX,&r));
        uint64_t n = t%32;
        CHECK(p[0].state.ram == ((7+3*n+n*(n-1)/2)&15));
        CHECK(p[1].state.ram == ((3+n)&15));
        CHECK(r.elapsed == t && !r.signals && !r.certified && r.folded && !r.replays && r.native < 256);
        CHECK(r.saturated == (i == 256));
        if (i != 256) CHECK(r.routed == 2*t && r.native+r.folded == 2*t);
        else CHECK(r.routed == UINT64_MAX && r.folded == UINT64_MAX);
    }
    fabric_free(f);
}

static void moving(Id4Engine *e) {
    Id4Watch alarm = {.mask.ram=1,.value.ram=1};
    Device d[] = {{e,&alarm,1,1},{e,&alarm,1,1},{e,&alarm,1,1}};
    Fabric *f = fabric_new(d,3,NULL,0,FABRIC_ADAPT);
    CHECK(f && fabric_groups(f) == 3);
    unsigned last = 0;
    unsigned replay = 0;
    for (unsigned j = 0; j < 45; ++j) {
        unsigned live = j/5%3;
        Id4Port p[3] = {0};
        p[live].state.ram = 1;
        Receipt r;
        CHECK(fabric_run(f,p,3,1000,1000,&r));
        CHECK(r.elapsed == 1 && r.signals == 1 && p[live].hits == 1 && r.queries == r.replays+3);
        CHECK(!!r.replays == (live != last));
        replay += !!r.replays;
        last = live;
    }
    CHECK(replay == 8);
    fabric_free(f);
}

int main(void) {
    uint8_t op = 0xf0;
    Id4Rom rom;
    id4_rom_init(&rom,&op,1);
    Id4Engine *e = engine_new(&rom,ENGINE_NATIVE);
    CHECK(e);
    controls(e);
    collision(e);
    distant(e);
    moving(e);
    engine_free(e);
    puts("collision_calls=20480 recurrence_queries=257 moving_events=45 priority_changes=8 saturation=pass");
}
