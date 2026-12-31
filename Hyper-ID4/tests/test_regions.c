#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include "../layer4/jit_compiler.h"

static uint64_t rng = UINT64_C(0x335eedbadd1a6e);
static uint64_t checks, returns, split_checks;
static unsigned modules;
static Id4Rom rom;
static Id4JitModule jit;

static uint64_t draw(void) {
    rng += UINT64_C(0x9e3779b97f4a7c15);
    return id4_mix64(rng);
}

static Id4State sample(unsigned pc, unsigned f) {
    Id4State s = {0};
    s.ram = draw();
    s.regs = (uint16_t)draw();
    s.pc = (uint8_t)pc;
    s.flags = (uint8_t)(f & 15);
    return s;
}

static void dump(const char *role, Id4State s) {
    fprintf(stderr, "%s pc=%02x regs=%04x flags=%x ram=%016" PRIx64 "\n",
            role, s.pc, s.regs, s.flags, s.ram);
}

static void compare(Id4State start, unsigned n, unsigned first, Id4State want) {
    Id4State got = start;
    if (first) {
        jit.fn(&got, first);
        ++split_checks;
    }
    jit.fn(&got, n - first);
    ++checks;
    if (id4_state_eq(got, want)) return;
    fprintf(stderr, "ROM %u mismatch at %u cycles, split %u, hex ", modules, n, first);
    for (unsigned i = 0; i < 256; ++i) fprintf(stderr, "%02x", rom.bytes[i]);
    fputc('\n', stderr);
    dump("start", start);
    dump("want", want);
    dump("got", got);
    exit(EXIT_FAILURE);
}

static void exercise(const uint8_t *loop, unsigned len, unsigned pc, unsigned period) {
    static const unsigned stops[] = {0, 1, 2, 7, 15, 16, 17, 31, 32, 33, 63, 64, 65, 127, 128, 129, 255, 256, 257};
    uint8_t data[256] = {0};
    if (len > 256) exit(EXIT_FAILURE);
    for (unsigned i = 0; i < len; ++i) data[(pc+i) & 255] = loop[i];
    id4_rom_init(&rom, data, sizeof data);
    ++modules;
    if (!jit_compile_rom(&jit, &rom) || !jit.fn) {
        fprintf(stderr, "Could not compile ROM %u\n", modules);
        exit(EXIT_FAILURE);
    }

    for (unsigned i = 0; i < 256; ++i) {
        Id4State s = sample(pc, i);
        if (i < 16) {
            s.ram = UINT64_C(0x1111111111111111) * i;
            s.regs = (uint16_t)(0x1111 * (15-i));
        }
        Id4State ref = s;
        unsigned limit = 2*period + 67;
        unsigned split = 1 + (unsigned)(draw() % (limit-1));
        for (unsigned t = 1; t <= limit; ++t) {
            ref = id4_step_rom(ref, &rom);
            if (period && ((ref.pc == s.pc) != (t % period == 0))) {
                fprintf(stderr, "Reference loop shape mismatch in ROM %u at %u\n", modules, t);
                exit(EXIT_FAILURE);
            }
            if (period && ref.pc == s.pc) ++returns;
            compare(s, t, 0, ref);
        }
        compare(s, limit, split, ref);
        unsigned end = limit + 4096 + (unsigned)(draw() & 511);
        for (unsigned t = limit; t < end; ++t) ref = id4_step_rom(ref, &rom);
        compare(s, end, 0, ref);
        compare(s, end, split, ref);
    }
    for (unsigned i = 0; i < 4096; ++i) {
        Id4State s = sample(i & 255, i >> 8);
        Id4State ref = s;
        unsigned done = 0;
        for (size_t j = 0; j < sizeof stops / sizeof *stops; ++j) {
            while (done < stops[j]) {
                ref = id4_step_rom(ref, &rom);
                ++done;
            }
            compare(s, done, 0, ref);
        }
        unsigned end = done + 1 + (unsigned)(draw() % 1024);
        for (unsigned t = done; t < end; ++t) ref = id4_step_rom(ref, &rom);
        compare(s, end, 0, ref);
        compare(s, end, 1 + (unsigned)(draw() % (end-1)), ref);
    }
    jit_free(&jit);
}

static void chain(unsigned n, unsigned pc, unsigned kind) {
    uint8_t code[256];
    for (unsigned i = 0; i < n; ++i) {
        unsigned off = 8*i;
        uint8_t in = (uint8_t)((3 + 7*i) & 15);
        uint8_t out = kind == 0 ? in : (uint8_t)((10 + 7*i) & 15);
        code[off] = 0xb0 | in;
        code[off+1] = kind < 2 || (i & 1) ? 0xe4 : 0xd4;
        code[off+2] = 0x70;
        code[off+3] = 0xf4;
        code[off+4] = i ? 0xf8 : 0xfc;
        code[off+5] = 0x70;
        code[off+6] = 0x41;
        code[off+7] = 0xc0 | out;
        if (kind == 1) {
            code[off+2] = 0x80;
            code[off+5] = 0x80;
            code[off+6] = 0x53;
        } else if (kind == 2) {
            code[off+2] = 0xc0 | in;
            code[off+5] = 0x12;
            code[off+6] = 0xc0 | out;
            code[off+7] = 0x21;
        } else if (kind == 3) {
            code[off] = (uint8_t)(draw() % 0xd0);
            code[off+2] = (uint8_t)(draw() % 0xd0);
            code[off+5] = (uint8_t)(draw() % 0xd0);
            code[off+6] = (uint8_t)(draw() % 0xd0);
            code[off+7] = (uint8_t)(draw() % 0xd0);
        }
    }
    code[8*n] = 0xfc;
    exercise(code, 8*n+1, pc, 6*n+1);
}

static void indirect(unsigned pc, const uint8_t addr[10], unsigned variant) {
    uint8_t code[77] = {0xb0 | addr[0], 0x70, 0xc0 | addr[0]};
    for (unsigned i = 1; i <= 9; ++i) {
        unsigned off = 3 + 8*(i-1);
        code[off] = 0xb0 | addr[i];
        code[off+1] = variant && i == 4 ? 0xd4 : 0xe4;
        code[off+2] = i < 8 ? 0x70 : 0x40;
        code[off+3] = 0xf4;
        code[off+4] = i == 1 ? 0xf9 : 0xf8;
        code[off+5] = i < 8 ? 0x70 : i == 8 ? 0x52 : 0x53;
        code[off+6] = i < 8 ? 0x41 : 0xf1;
        code[off+7] = 0xc0 | addr[i];
    }
    code[75] = 0xb0 | addr[0];
    code[76] = 0xfb;
    exercise(code, sizeof code, pc, 59);
}

int main(void) {
    static const uint8_t equal[] = {0xd3,0xc3,0xf3,0x1f,0xab,0x80,0xfa};
    static const uint8_t nested[] = {0xd7,0xe3,0xc0,0xf3,0x13,0xcf,0xf6,0xf2,0xf8,0xbc,0x72,0xc8,0xfc};
    static const uint8_t nested2[] = {0xe7,0xd3,0x2c,0xf3,0x7c,0xa3,0xf6,0xf2,0xf8,0x51,0x18,0x65,0xfc};
    static const uint8_t unequal[] = {0xe3,0x11,0xf3,0x24,0xf1,0xd2,0xfa,0xff};
    static const uint8_t escape[] = {0x11,0xd4,0x78,0xc1,0xfc,0x87,0xf0};
    static const uint8_t abutting[] = {0xd1,0xe1,0xd3,0x17,0xf3,0xc8,0x26,0x10,0xf8};
    exercise(equal, sizeof equal, 0, 5);
    exercise(nested, sizeof nested, 252, 7);
    exercise(nested2, sizeof nested2, 0, 7);
    exercise(unequal, sizeof unequal, 254, 0);
    exercise(escape, sizeof escape, 0, 0);
    exercise(abutting, sizeof abutting, 255, 7);
    static const unsigned lengths[] = {1, 2, 3, 4, 5, 8, 9, 12, 15, 16, 20, 31};
    static const unsigned headers[] = {0, 0, 250, 7, 213, 0, 3, 255, 190, 0, 0, 173};
    for (unsigned i = 0; i < sizeof lengths / sizeof *lengths; ++i)
        chain(lengths[i], headers[i], i % 4);
    indirect(9, (const uint8_t[]){15, 14, 13, 12, 11, 10, 9, 8, 15, 10}, 0);
    indirect(0, (const uint8_t[]){0, 1, 2, 2, 3, 4, 5, 6, 0, 2}, 1);
    static const uint8_t early[] = {0xd4,0x11,0xcf,0xfd,0xbf,0xf0};
    static const uint8_t two[] = {0xd6,0x11,0xcf,0xe5,0xc0,0xfb,0xbf,0xf0,0xb0,0xf0};
    static const uint8_t minus[] = {0xbf,0x21,0xcf,0xe2,0xfc,0xb0,0xf0};
    static const uint8_t alias[] = {0x10,0xa3,0xd3,0xc0,0xfc,0xcf,0xf0};
    static const uint8_t shift[] = {0x21,0x71,0xc2,0xe2,0xfc,0x81,0xf0};
    static const uint8_t changed[] = {0x11,0x9a,0xaf,0xd2,0xfc,0xce,0xf0};
    uint8_t limit[33] = {[0]=0xd0,[7]=0xf2,[8]=0xf8,[15]=0xf2,[16]=0xf8,
                         [23]=0xf2,[24]=0xf8,[31]=0xf9};
    exercise(early, sizeof early, 0, 0);
    exercise(early, sizeof early, 254, 0);
    exercise(two, sizeof two, 250, 0);
    exercise(minus, sizeof minus, 0, 0);
    exercise(alias, sizeof alias, 252, 0);
    exercise(shift, sizeof shift, 0, 0);
    exercise(changed, sizeof changed, 251, 0);
    exercise(limit, 32, 0, 0);
    limit[31] = 0;
    limit[32] = 0xf8;
    exercise(limit, 33, 0, 0);
    printf("PASS %u branch ROMs, %" PRIu64 " state checks, %" PRIu64
           " split runs, %" PRIu64 " fixed-cost returns\n", modules, checks, split_checks, returns);
    return 0;
}
