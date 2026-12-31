#include "../../layer4/jit_compiler.h"
#include <dlfcn.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

static Id4Rom rom;
static Id4JitModule jit;
static uint64_t *rounds, *plain;
static uint64_t seed = UINT64_C(0x5e32cadf3715f86d);
static unsigned direct, powers, splits, fallbacks, basis;

static uint64_t draw(void) {
    seed = id4_mix64(seed + UINT64_C(0x9e3779b97f4a7c15));
    return seed;
}

static void compile(const uint8_t *bytes, unsigned size) {
    id4_rom_init(&rom, bytes, size);
    if (!jit_compile_exact(&jit, &rom)) exit(1);
    rounds = dlsym(jit.dl_handle, "id4_exact_rounds");
    plain = dlsym(jit.dl_handle, "id4_plain");
    if (!rounds || (getenv("REQUIRE_AUDIT") && !plain)) exit(1);
}

static Id4State step(Id4State s, uint64_t cycles) {
    while (cycles--) s = id4_step_rom(s, &rom);
    return s;
}

static void dump(Id4State s) {
    fprintf(stderr, "PC %u RAM %016" PRIx64 " registers %04x flags %02x\n", s.pc, s.ram, s.regs, s.flags);
}

static void check(Id4State start, uint64_t cycles, Id4State want, unsigned length, uint64_t expected) {
    Id4State got = start;
    uint64_t prev = plain ? *plain : 0;
    jit.fn(&got, cycles);
    uint64_t exact = jit_evaluated_cycles(&jit);
    if (!id4_state_eq(got, want) || exact > cycles ||
        (length && (*rounds != expected || exact != expected*length)) ||
        (length && expected && plain && *plain-prev != cycles-exact)) {
        fprintf(stderr, "Mismatch at %" PRIu64 " cycles, actual %" PRIu64 " rounds and %" PRIu64
                " exact cycles, expected %" PRIu64 " rounds of %u\n", cycles, *rounds, exact, expected, length);
        dump(start);
        dump(got);
        dump(want);
        exit(1);
    }
}

static uint32_t product(uint32_t a, uint32_t b) {
    uint64_t poly = 0;
    for (int i = 0; i < 32; ++i)
        if ((b >> i) & 1) poly ^= (uint64_t)a << i;
    for (int i = 62; i >= 32; --i)
        if ((poly >> i) & 1) poly ^= UINT64_C(0x100400007) << (i-32);
    return (uint32_t)poly;
}

static Id4State polynomial(Id4State s, uint64_t cycles) {
    uint64_t q = cycles/59;
    if (!q) return step(s, cycles);
    uint32_t p = 1;
    for (int i = 63; i >= 0; --i) {
        p = product(p, p);
        if ((q >> i) & 1) p = product(p, 2);
    }
    uint32_t word = product((uint32_t)s.ram, p);
    unsigned lo = word & 15;
    s.ram = (s.ram & UINT64_C(0xffffffff00000000)) | word;
    s.regs = 0x4710 | lo;
    s.flags = (s.flags & 8) | (lo == 0) | ((lo & 1) << 1) | ((lo & 8) >> 1);
    return step(s, cycles%59);
}

static void trial(Id4State start, uint64_t cycles) {
    Id4State want = polynomial(start, cycles);
    check(start, cycles, want, 59, cycles >= 118 ? cycles/59-1 : 0);
    ++powers;
    uint64_t a = cycles ? draw()%cycles : 0;
    Id4State mid = start;
    jit.fn(&mid, a);
    if (!id4_state_eq(mid, polynomial(start, a))) exit(1);
    check(mid, cycles-a, want, 0, 0);
    ++splits;
}

static void lfsr(void) {
    uint8_t bytes[256];
    FILE *f = fopen("roms/lfsr32.rom", "rb");
    if (!f) exit(1);
    size_t size = fread(bytes, 1, sizeof bytes, f);
    if (fclose(f) || size != 86) exit(1);
    compile(bytes, size);
    for (unsigned i = 0; i < 256; ++i) {
        Id4State s = {draw(), 0x4710 | (draw() & 15), 9, i & 15};
        if (i < 32) s.ram = UINT64_C(1) << (31-i);
        if (i == 32) s.ram = 0;
        if (i == 33) s.ram = UINT64_MAX;
        Id4State ref = s;
        for (unsigned c = 0; c < 4*59; ++c) {
            if (!id4_state_eq(ref, polynomial(s, c))) {
                fprintf(stderr, "Polynomial calibration failed at sample %u cycle %u\n", i, c);
                exit(1);
            }
            check(s, c, ref, 59, c >= 118 ? c/59-1 : 0);
            ref = id4_step_rom(ref, &rom);
            ++direct;
        }
        Id4State arbitrary = {draw(), draw() & 65535, i, draw() & 255};
        check(arbitrary, 4097+i, step(arbitrary, 4097+i), 0, 0);
        ++direct;
        s.regs ^= 1U << (4 + i%12);
        check(s, 4097, step(s, 4097), 59, 0);
        ++fallbacks;
        s.regs = 0x4710;
        s.flags = i;
        check(s, 128, step(s, 128), 59, i > 15 ? 0 : 1);
        ++direct;
        s.flags &= 15;
        trial(s, UINT64_MAX-i);
        for (unsigned j = 0; j < 32; ++j) trial(s, draw());
    }
    Id4State s = step(id4_state_zero(), 9);
    unsigned factors[] = {3, 5, 17, 257, 65537};
    uint64_t period = UINT64_C(59)*UINT32_MAX;
    if (!id4_state_eq(polynomial(s, period), s)) exit(1);
    for (unsigned i = 0; i < 5; ++i)
        if (polynomial(s, period/factors[i]).ram == s.ram) exit(1);
    for (unsigned k = 0; k < 59; ++k) {
        uint64_t c = 59*((UINT64_C(1) << k)+1);
        for (unsigned j = 0; j <= 32; ++j) {
            Id4State e = s;
            e.ram = j ? UINT64_C(1) << (j-1) : 0;
            check(e, c, polynomial(e, c), 59, UINT64_C(1) << k);
            ++basis;
        }
    }
    for (unsigned i = 0; i < 64; ++i) {
        uint64_t k = UINT64_C(1) << i;
        for (unsigned j = 0; j < 3; ++j) {
            trial(s, k-1+j);
            if (k < UINT64_MAX/59) {
                trial(s, 59*k-1+j);
                trial(s, 59*(k+1)-1+j);
            }
        }
    }
    for (unsigned i = 0; i < 59; ++i) trial(s, UINT64_C(59)*UINT32_MAX+i);
    check(id4_state_zero(), UINT64_MAX, polynomial(s, UINT64_MAX-9), 59, (UINT64_MAX-9)/59-1);
    ++powers;
    jit_free(&jit);
}

static void wide(uint8_t *rom_bytes, bool extra) {
    for (unsigned i = 0; i <= 8; ++i) {
        rom_bytes[8*i] = 0xf2;
        rom_bytes[8*i+1] = i ? 0xf8 : 0xff;
        if (i == 8) break;
        for (unsigned j = 0; j < 2; ++j) {
            unsigned pc = 8*i+2+3*j;
            rom_bytes[pc] = 0xb0 | (2*i+j);
            rom_bytes[pc+1] = extra && !i && !j ? 0x51 : 0x60;
            rom_bytes[pc+2] = 0xc0 | (2*i+j);
        }
    }
    rom_bytes[66] = 0xd2;
    rom_bytes[67] = 0xfe;
    rom_bytes[68] = 0xfd;
}

static void synthetic(void) {
    uint8_t bytes[256] = {0xbf,0x60,0x51,0xcf,0xe3,0x94,0xfa,0x95,0xf8};
    memcpy(bytes+16, bytes, 9);
    bytes[18] = 0x31;
    wide(bytes+32, false);
    wide(bytes+112, true);
    memcpy(bytes+184, bytes, 9);
    bytes[185] = 0x70;
    bytes[186] = 0x60;
    const uint8_t bit[] = {0xe3,0x98,0xf3,0x90,0xf1,0x70,0xfa};
    const uint8_t nonlinear[] = {0xd3,0x90,0xf3,0x91,0xf1,0x51,0xfa};
    memcpy(bytes+200, bit, sizeof bit);
    memcpy(bytes+216, nonlinear, sizeof nonlinear);
    compile(bytes, sizeof bytes);
    for (unsigned i = 0; i < 4096; ++i) {
        Id4State s = {(draw() >> 4) | ((uint64_t)(i & 15) << 60), (draw() & 0xff0f) | (i & 240), 0, i >> 8};
        for (unsigned c = 63; c < 70; ++c) {
            check(s, c, step(s, c), 7, c/7-1);
            ++direct;
            s.pc = 16;
            check(s, c, step(s, c), 7, 0);
            ++fallbacks;
            s.pc = 0;
        }
        s.pc = 112;
        check(s, 255, step(s, 255), 68, 0);
        ++fallbacks;
        s.pc = 216;
        check(s, 255, step(s, 255), 5, 0);
        ++fallbacks;
        for (unsigned t = 0; t < 4; ++t) {
            const unsigned lengths[] = {7, 68, 7, 5};
            const unsigned heads[] = {0, 32, 184, 200};
            unsigned len = lengths[t];
            s.pc = heads[t];
            check(s, 255, step(s, 255), len, 255/len-1);
            ++direct;
            uint64_t c = i < 256 ? UINT64_MAX-i : draw() | 1024;
            uint64_t reduced = len*((c/len & 1) ? 1 : 2) + c%len;
            if (t == 2) reduced = 5*len + c%len;
            check(s, c, step(s, reduced), len, c/len-1);
            ++powers;
        }
    }
    jit_free(&jit);
}

int main(void) {
    Id4State a = {draw(), draw() & 65535, draw() & 255, draw() & 255};
    if (!id4_state_eq(a, a)) return 1;
    for (unsigned i = 0; i < 96; ++i) {
        Id4State b = a;
        if (i < 64) b.ram ^= UINT64_C(1) << i;
        else if (i < 80) b.regs ^= 1U << (i-64);
        else if (i < 88) b.pc ^= 1U << (i-80);
        else b.flags ^= 1U << (i-88);
        if (id4_state_eq(a, b)) {
            fprintf(stderr, "State equality missed bit %u\n", i);
            return 1;
        }
    }
    lfsr();
    synthetic();
    printf("PASS linear exact, %u scalar comparisons, %u basis probes, %u power checks, %u split calls, %u rejections\n",
           direct, basis, powers, splits, fallbacks);
    return 0;
}
