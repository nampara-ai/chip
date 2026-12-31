#include "../engine.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"engine failure at %d: %s\n",__LINE__,#x); exit(1); } } while (0)

static uint64_t seed, cases, comparisons, ties, stamps;

static uint64_t sample(void) {
    return id4_mix64(++seed);
}

static Id4Run simple(const Id4Rom *rom, const Id4Watch *w, size_t n, Id4State s, uint64_t stop) {
    Id4Run r = {0};
    while (!r.hits && r.elapsed < stop) {
        uint8_t op = rom->bytes[s.pc];
        s = id4_step_rom(s,rom);
        ++r.elapsed;
        for (size_t i = 0; i < n; ++i) {
            Id4State m = w[i].mask, v = w[i].value;
            if ((op&w[i].op_mask) != (w[i].op_value&w[i].op_mask)) continue;
            if ((s.ram&m.ram) == (v.ram&m.ram) && (s.regs&m.regs) == (v.regs&m.regs) &&
                (s.pc&m.pc) == (v.pc&m.pc) && (s.flags&m.flags) == (v.flags&m.flags))
                r.hits += UINT64_C(1)<<i;
        }
    }
    r.state = s;
    return r;
}

static void compare(Id4Engine *e, Id4State s, const Id4Watch *w, size_t n, uint64_t limit,
                    uint64_t uses, Id4Run ref) {
    EngineStats before = engine_stats(e);
    Id4Run got;
    CHECK(engine_query(e,w,n,s,limit,uses,&got));
    CHECK(got.hits == ref.hits && got.elapsed == ref.elapsed && id4_state_eq(got.state,ref.state));
    CHECK(got.scalar+got.certified == got.elapsed && got.blocks <= got.certified);
    EngineStats after = engine_stats(e);
    CHECK(after.calls-before.calls == 1 && after.certified_clocks-before.certified_clocks == got.certified);
    uint64_t native = after.native_clocks-before.native_clocks;
    CHECK(native+after.scalar_clocks-before.scalar_clocks == got.scalar);
    CHECK(after.native_calls-before.native_calls == !!native);
    ++comparisons;
}

static void all_opcodes(void) {
    uint8_t ops[256];
    for (unsigned j = 0; j < 256; ++j) ops[j] = j;
    Id4Rom rom;
    id4_rom_init(&rom,ops,256);
    Id4Engine *e = engine_new(&rom,ENGINE_NATIVE);
    CHECK(e);
    for (unsigned op = 0; op < 256; ++op) {
        Id4Watch w = {.op_mask=255,.op_value=op};
        for (unsigned flags = 0; flags < 16; ++flags) for (unsigned ab = 0; ab < 256; ++ab) {
            Id4State s = {.ram=(ab&15)*UINT64_C(0x1111111111111111),.regs=ab*257,.pc=op,.flags=flags};
            s.regs = id4_set_reg(s.regs,(op>>2)&3,ab&15);
            s.regs = id4_set_reg(s.regs,op&3,ab>>4);
            compare(e,s,&w,1,1,1,(Id4Run){.elapsed=1,.hits=1,.state=id4_step_rom(s,&rom)});
            ++cases;
        }
    }
    Id4Run r;
    Id4Watch bad = {.mask.flags=16};
    CHECK(!engine_query(e,&bad,1,(Id4State){0},1,1,&r));
    CHECK(!engine_query(e,NULL,0,(Id4State){.flags=16},1,1,&r));
    CHECK(!engine_query(e,NULL,1,(Id4State){0},1,1,&r));
    CHECK(!engine_query(e,NULL,0,(Id4State){0},1,0,&r));
    CHECK(!engine_query(e,NULL,0,(Id4State){0},1,1,NULL));
    CHECK(!engine_query(e,&bad,65,(Id4State){0},1,1,&r));
    CHECK(engine_stats(e).calls == cases && engine_stats(e).native_clocks == cases);
    engine_free(e);
}

static void changed(void) {
    for (unsigned k = 0; k < 128; ++k) {
        Id4Rom rom;
        uint8_t data[256];
        for (unsigned j = 0; j < 256; ++j) data[j] = sample();
        id4_rom_init(&rom,data,256);
        Id4Engine *a = engine_new(&rom,ENGINE_AUTO), *b = engine_new(&rom,ENGINE_NATIVE);
        CHECK(a && b);
        for (unsigned j = 0; j < 48; ++j) {
            Id4State s = {0};
            s.ram = sample();
            s.regs = sample();
            s.pc = j < 3 ? 255 : sample();
            s.flags = sample()&15;
            Id4Watch w[64] = {0};
            unsigned n = j%4 == 3 ? 64 : j%4;
            for (unsigned i = 0; i < n; ++i) {
                w[i].op_mask = sample();
                w[i].op_value = sample();
                w[i].value.pc = sample();
                w[i].mask.pc = sample()&0x75;
                w[i].value.ram = sample();
                w[i].mask.ram = sample()&7;
            }
            if (n == 64) {
                w[0] = (Id4Watch){.op_mask=255,.op_value=data[s.pc]};
                w[63] = w[0];
            }
            uint64_t limit = j == 0 ? 0 : 1+sample()%1024;
            Id4Run ref = simple(&rom,w,n,s,limit);
            if (ref.hits&(ref.hits-1)) ++ties;
            stamps += ref.elapsed;
            compare(a,s,w,n,limit,1,ref);
            compare(b,s,w,n,limit,1,ref);
        }
        CHECK(!engine_stats(a).builds && !engine_stats(b).builds);
        engine_free(a);
        engine_free(b);
    }
}

static void growth(void) {
    uint8_t ops[] = {0x91,0xa4,0xb0,0x11,0xc0,0xfd};
    Id4Rom rom;
    id4_rom_init(&rom,ops,sizeof ops);
    Id4Engine *e = engine_new(&rom,ENGINE_AUTO);
    CHECK(e);
    Id4Watch w = {.op_mask=255,.op_value=0xb1};
    Id4State s = {0};
    Id4Run ref = simple(&rom,&w,1,s,1000000);
    compare(e,s,&w,1,1000000,1,ref);
    CHECK(!engine_stats(e).builds && engine_stats(e).native_clocks == ref.elapsed);
    compare(e,s,&w,1,1000000,UINT64_MAX,ref);
    CHECK(engine_stats(e).builds && engine_stats(e).certified_clocks);
    w.op_value = 0xc0;
    compare(e,s,&w,1,UINT64_MAX,UINT64_MAX,simple(&rom,&w,1,s,8));
    engine_free(e);
}

int main(int argc, char **argv) {
    CHECK(argc == 2 && strlen(argv[1]) == 16 && strspn(argv[1],"0123456789abcdefABCDEF") == 16);
    seed = strtoull(argv[1],NULL,16);
    all_opcodes();
    changed();
    growth();
    printf("seed=%s opcode_inputs=%"PRIu64" comparisons=%"PRIu64" random_ticks=%"PRIu64" ties=%"PRIu64"\n",
           argv[1],cases,comparisons,stamps,ties);
}
