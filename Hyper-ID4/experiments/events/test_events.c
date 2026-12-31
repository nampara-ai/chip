#include "events.c"

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "failed line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

static uint64_t comparisons;

static bool same(Id4Run a, Id4Run b) {
    return a.hits == b.hits && a.elapsed == b.elapsed && id4_state_eq(a.state,b.state);
}

static Id4Run reference(const Id4Rom *rom, Id4State s, const Id4Watch *w, size_t n, uint64_t limit) {
    Id4Run r = {.state=s};
    while (r.elapsed < limit && !r.hits) {
        uint8_t op = rom->bytes[r.state.pc];
        r.state = id4_step(r.state,op);
        ++r.elapsed;
        for (size_t i = 0; i < n; ++i) {
            Id4State a = w[i].mask, v = w[i].value;
            if ((op&w[i].op_mask) == (w[i].op_value&w[i].op_mask) &&
                (r.state.ram&a.ram) == (v.ram&a.ram) && (r.state.pc&a.pc) == (v.pc&a.pc) &&
                (r.state.regs&a.regs) == (v.regs&a.regs) && (r.state.flags&a.flags) == (v.flags&a.flags))
                r.hits |= UINT64_C(1)<<i;
        }
    }
    return r;
}

static void verify(const Id4Events *p, const Id4Rom *rom, const Id4Watch *w,
                   unsigned count, Id4State start, uint64_t limit) {
    Id4Run r = id4_until(p,start,limit);
    Id4Run check = reference(rom,start,w,count,limit);
    CHECK(same(r,check) && r.scalar == r.elapsed-r.certified);
    CHECK(r.certified <= r.elapsed && r.blocks <= r.certified && !!r.blocks == !!r.certified);
    uint64_t credit = 1+(comparisons%7);
    Id4Run a = id4_until_bounded(p,start,limit,credit);
    CHECK(a.blocks+a.scalar <= credit && a.elapsed <= r.elapsed);
    if (a.elapsed != limit && !a.hits) CHECK(a.blocks+a.scalar == credit);
    if (a.hits || a.elapsed == limit) CHECK(same(a,r));
    else {
        Id4Run b = id4_until(p,a.state,limit-a.elapsed);
        b.elapsed += a.elapsed;
        CHECK(same(b,r));
    }
    ++comparisons;
}

static void opcodes(void) {
    unsigned cap = 32768;
    Builder b = {.capacity=cap, .mask=cap-1, .used=2, .fuel=UINT64_MAX};
    b.nodes = calloc(cap,sizeof(Node));
    b.unique = calloc(2*cap,sizeof(Ref));
    b.memo = calloc(cap,sizeof(Memo));
    CHECK(b.nodes && b.unique && b.memo);
    b.nodes[0].bit = b.nodes[1].bit = STATE_BITS;
    unsigned checks = 0;
    for (unsigned op = 0; op < 256; ++op) {
        Summary power = {.ram=UINT64_MAX,.meta=0xfffff};
        for (unsigned i = 0; i < STATE_BITS; ++i) power.state[i] = node(&b,i,0,1);
        advance(&b,power.state,op);
        CHECK(!b.failed);
        for (unsigned word = 0; word < 4096; ++word) {
            Id4State s = {.ram=id4_mix64(word),.pc=(uint8_t)word,.regs=0xc7ea,.flags=word>>8};
            s.regs = id4_set_reg(s.regs,(op>>2)&3,word);
            s.regs = id4_set_reg(s.regs,op&3,word>>4);
            s.ram = id4_set_ram(s.ram,op&15,word);
            Id4State x = jump(b.nodes,&power,s);
            unsigned cond = op>>4;
            bool take = cond == 13 ? s.flags&1 : cond == 14 && (s.flags&2);
            x.pc = take ? branch_to(s.pc,op) : after(s.pc,op);
            CHECK(id4_state_eq(x,id4_step(s,op)));
            ++checks;
        }
    }
    free(b.nodes);
    free(b.unique);
    free(b.memo);
    printf("opcode_checks=%u\n",checks);
}

static void edge_cases(void) {
    Id4Rom rom = {0};
    Id4Watch w = {0};
    CHECK(!id4_events_new(NULL,&w,1,0));
    CHECK(!id4_events_new(&rom,NULL,1,0));
    CHECK(!id4_events_new(&rom,&w,65,0));
    CHECK(!id4_events_new(&rom,&w,1,UINT32_MAX));
    w.mask.flags = 16;
    CHECK(!id4_events_new(&rom,&w,1,0));
    CHECK(!id4_events_info(NULL).levels);
    id4_events_free(NULL);
    w.mask.flags = 0;
    Id4State z = id4_state_zero();
    Id4Events *p = id4_events_new(&rom,&w,1,0);
    CHECK(p && !id4_events_info(p).levels);
    CHECK(!id4_until(p,z,0).hits && id4_until(p,z,UINT64_MAX).elapsed == 1);
    CHECK(id4_until(p,z,1).hits == 1);
    id4_events_free(p);
    p = id4_events_new(&rom,NULL,0,0);
    CHECK(p && id4_events_info(p).levels == 56);
    Id4Run r = id4_until(p,z,UINT64_MAX);
    CHECK(!r.hits && r.state.pc == 255 && r.elapsed == UINT64_MAX && r.scalar == 255 && r.blocks == 56);
    CHECK(!id4_until_bounded(p,z,UINT64_MAX,0).elapsed);
    id4_events_free(p);
    rom.bytes[0] = 0xf0;
    p = id4_events_new(&rom,NULL,0,0);
    CHECK(p && id4_events_info(p).levels == 64);
    r = id4_until(p,z,UINT64_MAX);
    CHECK(!r.hits && !r.state.pc && r.elapsed == UINT64_MAX && !r.scalar && r.blocks == 64);
    id4_events_free(p);
    uint8_t code[] = {0x9a,0xc3,0x90,0xc3,0xfc};
    id4_rom_init(&rom,code,sizeof code);
    w = (Id4Watch){.mask.ram=0xf000,.value.ram=0xa000};
    p = id4_events_new(&rom,&w,1,0);
    CHECK(p);
    rom.bytes[1] = w.mask.ram = 0;
    r = id4_until(p,z,5000);
    CHECK(r.hits == 1 && r.elapsed == 2 && r.state.ram == 0xa000);
    id4_events_free(p);
    printf("limits_and_transient=pass\n");
}

static void profiles(void) {
    uint8_t bytes[] = {0x91,0xac,0x90,0x13,0xd2,0xfe,0x17,0xd2,0xfb,0x1b,0xf9};
    Id4Rom rom;
    id4_rom_init(&rom,bytes,sizeof bytes);
    Id4Watch w[] = {
        {.mask={.pc=255,.flags=5,.regs=0xf00},.value={.pc=10,.regs=0x300},.op_mask=255,.op_value=0x1b},
        {.mask={.regs=0xfff},.value={.regs=0x320}},
        {.mask={.regs=0xfff},.value={.regs=0x320},.op_mask=0xf0,.op_value=0x10}
    };
    unsigned caps[] = {1,2,50,88,160,256,1024,2048,4096,0};
    for (unsigned k = 0; k < sizeof caps/sizeof *caps; ++k) {
        Id4Events *p = id4_events_new(&rom,w,3,caps[k]);
        CHECK(p);
        Id4EventInfo a = id4_events_info(p);
        CHECK((!caps[k] || a.nodes <= caps[k]) && (!k ? !a.levels : true));
        if (!caps[k]) CHECK(a.levels >= 10 && a.head == 3);
        for (unsigned i = 0; i < 4096; ++i) {
            Id4State s = {.regs=0x1000|i,.pc=3,.flags=i&15,.ram=id4_mix64(i)};
            verify(p,&rom,w,3,s,64+(i%479));
            if (!(i%31)) {
                s.regs ^= 0x1000;
                verify(p,&rom,w,3,s,8000);
                CHECK(id4_until(p,s,8000).scalar == 8000);
            }
        }
        id4_events_free(p);
    }
}

static void mutants(void) {
    uint8_t data[] = {0x91,0xa4,0xb0,0x11,0xc0,0xfd};
    Id4Rom rom;
    id4_rom_init(&rom,data,sizeof data);
    Id4Watch w = {.op_mask=255,.op_value=0xc0,.mask.ram=15,.value.ram=8};
    Id4Events *p = id4_events_new(&rom,&w,1,0);
    CHECK(p && p->info.levels == 4);
    Id4State z = id4_state_zero();
    Id4Run expected = reference(&rom,z,&w,1,256);
    CHECK(same(id4_until(p,z,256),expected));
    Summary *top = p->levels+3;
    Summary saved = *top;
    top->veto = 0;
    CHECK(!same(id4_until(p,z,256),expected));
    *top = saved;
    top = p->levels+2;
    saved = *top;
    top->fixed ^= 1;
    CHECK(!same(id4_until(p,z,256),expected));
    *top = saved;
    top->state[2] = 0;
    CHECK(!same(id4_until(p,z,256),expected));
    *top = saved;
    CHECK(same(id4_until(p,z,256),expected));
    id4_events_free(p);
    printf("mutants_detected=3 restored=pass\n");
}

int main(void) {
    opcodes();
    edge_cases();
    profiles();
    mutants();
    printf("profile_comparisons=%" PRIu64 "\n",comparisons);
}
