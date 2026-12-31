#include "../layer4/jit_compiler.c"
#include <assert.h>

static uint64_t seed = 0x11d432;
static uint64_t draw(void) {
    seed += UINT64_C(0x9e3779b97f4a7c15);
    return id4_mix64(seed);
}

static Id4State evaluate(const Logic *l, const Wiring *w, Id4State s) {
    uint8_t bits[MAX_GATES];
    bits[0] = 0;
    bits[1] = 1;
    for (unsigned i = 0; i < 64; i++) bits[INPUT_BASE+i] = (s.ram >> i) & 1;
    for (unsigned i = 0; i < 16; i++) bits[INPUT_BASE+64+i] = (s.regs >> i) & 1;
    for (unsigned i = 0; i < 4; i++) bits[INPUT_BASE+80+i] = (s.flags >> i) & 1;
    for (unsigned i = FIRST_GATE; i < l->next; i++) {
        Gate g = l->g[i];
        assert(g.a < i && g.b < i);
        uint8_t a = bits[g.a], b = bits[g.b];
        bits[i] = g.op == '&' ? a & b : g.op == '|' ? a | b : a ^ b;
    }
    Id4State out = {0, 0, s.pc, 0};
    for (unsigned i = 0; i < 64; ++i) out.ram |= (uint64_t)bits[w->bit[i]] << i;
    for (unsigned i = 0; i < 16; ++i) out.regs |= bits[w->bit[64+i]] << i;
    for (unsigned i = 0; i < 4; ++i) out.flags |= bits[w->bit[80+i]] << i;
    return out;
}

static void instructions(void) {
    unsigned comparisons = 0;
    for (unsigned op = 0; op < 0xd0; ++op) {
        Logic l = {.next = FIRST_GATE};
        Wiring w;
        for (unsigned i = 0; i < STATE_BITS; i++) w.bit[i] = INPUT_BASE+i;
        lower_op(&l, &w, op);
        assert(!l.overflow);
        for (unsigned n = 0; n < 4096; ++n) {
            Id4State s = {draw(), draw(), 0, n >> 8};
            s.regs = id4_set_reg(s.regs, (op >> 2) & 3, (n >> 4) & 15);
            s.regs = id4_set_reg(s.regs, op & 3, n & 15);
            s.ram = id4_set_ram(s.ram, op & 15, (n >> 4) & 15);
            Id4State want = id4_step(s, op);
            want.pc = s.pc;
            assert(id4_state_eq(evaluate(&l, &w, s), want));
            ++comparisons;
        }
    }
    printf("PASS %u data instruction comparisons across all 208 encodings\n", comparisons);
}

static void diamonds(void) {
    unsigned tests = 0;
    for (unsigned k = 0; k < 1024; ++k) {
        Id4Rom rom = {0};
        unsigned n = 1 + k % 9;
        for (unsigned j = 0; j < n; ++j) {
            uint8_t *p = rom.bytes + j*8;
            p[0] = draw()%208;
            p[1] = draw()&1 ? 0xd4 : 0xe4;
            p[2] = draw()%208;
            p[3] = 0xf4;
            p[4] = j ? 0xf8 : 0xfc;
            p[5] = draw()%208;
            p[6] = draw()%208;
            p[7] = draw()%208;
        }
        rom.bytes[8*n] = 0xfc;
        Region r;
        Wiring w;
        Logic l;
        assert(discover(&r, &rom, 0) && r.entry.length == 6*n+1);
        assert(lower_region(&r, &rom, &l, &w));
        for (unsigned j = 0; j < 64; ++j) {
            Id4State s = {draw(), draw(), 0, j & 15};
            Id4State ref = s;
            for (unsigned t = 0; t < r.entry.length; ++t) ref = id4_step_rom(ref, &rom);
            assert(id4_state_eq(ref, evaluate(&l, &w, s)));
            ++tests;
        }
    }
    printf("PASS %u state comparisons across 1024 generated branch graphs\n", tests);
}

int main(void) {
    instructions();
    diamonds();
    return 0;
}
