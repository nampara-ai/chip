#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include "layer4/jit_compiler.h"

static uint64_t seed = UINT64_C(0xc331d4c4a11057);
static uint64_t comparisons, splits, reference_steps, starts, gates, outcomes;
static unsigned modules, varying, long_loops, wrapped;
static Id4Rom rom;
static Id4JitModule jit;
static uint8_t choices[256];
static const char *kind;
static unsigned head;

static uint64_t draw(void) {
    seed = seed * UINT64_C(6364136223846793005) + UINT64_C(1442695040888963407);
    return id4_mix64(seed);
}

static Id4State sample(unsigned pc, unsigned f) {
    Id4State s = id4_state_zero();
    s.ram = draw();
    s.regs = (uint16_t)draw();
    s.pc = (uint8_t)pc;
    s.flags = (uint8_t)(f & 15);
    return s;
}

static Id4State advance(Id4State s) {
    unsigned op = rom.bytes[s.pc] >> 4;
    if (op == 13 || op == 14)
        choices[s.pc] |= (s.flags & (op == 13 ? 1 : 2)) ? 2 : 1;
    ++reference_steps;
    return id4_step_rom(s, &rom);
}

static void dump(const char *label, Id4State s) {
    fprintf(stderr, "%s PC=%02x regs=%04x flags=%x RAM=%016" PRIx64 "\n",
            label, s.pc, s.regs, s.flags, s.ram);
}

static void check(Id4State start, unsigned n, unsigned first, Id4State want) {
    Id4State got = start;
    if (first <= n) {
        jit.fn(&got, first);
        jit.fn(&got, n - first);
        ++splits;
    } else {
        jit.fn(&got, n);
    }
    ++comparisons;
    if (id4_state_eq(got, want)) return;
    fprintf(stderr, "Mismatch ROM %u %s head=%u length=%u cycles=%u split=%d\n",
            modules, kind, head, rom.length, n, first <= n ? (int)first : -1);
    for (unsigned i = 0; i < 256; ++i) fprintf(stderr, "%02x", rom.bytes[i]);
    fputc('\n', stderr);
    dump("start", start);
    dump("expected", want);
    dump("actual", got);
    exit(EXIT_FAILURE);
}

static void sparse(Id4State s, unsigned extra) {
    static const unsigned stops[] = {0,1,2,7,15,16,17,31,32,33,34,63,64,65,95,96,97,127,128,129,255,256,257};
    ++starts;
    Id4State ref = s;
    unsigned done = 0;
    for (unsigned i = 0; i < sizeof stops / sizeof *stops; ++i) {
        unsigned n = stops[i];
        while (done < n) {
            ref = advance(ref);
            ++done;
        }
        check(s, n, n + 1, ref);
    }
    unsigned end = done + extra;
    while (done < end) {
        ref = advance(ref);
        ++done;
    }
    check(s, end, end + 1, ref);
    check(s, end, (unsigned)(draw() % (end + 1)), ref);
}

static void window(Id4State s, unsigned cost) {
    ++starts;
    Id4State ref = s;
    for (unsigned n = 0; n <= 2 * cost + 35; ++n) {
        if (n) ref = advance(ref);
        check(s, n, n + 1, ref);
        if (n >= 31 && n <= 35) check(s, n, n - 1, ref);
        if (n == cost || n == 2 * cost || n == cost + 33) {
            const unsigned cuts[] = {0,1,31,32,33,cost - 1,cost,cost + 1,n};
            for (unsigned i = 0; i < sizeof cuts / sizeof *cuts; ++i)
                if (cuts[i] <= n) check(s, n, cuts[i], ref);
        }
    }
}

static void exercise(const char *name, const uint8_t *bytes, unsigned len,
                     unsigned origin, unsigned max_return, bool sweep) {
    uint8_t raw[256] = {0};
    if (!len || len > 256 || max_return > 256 || origin > 255) exit(EXIT_FAILURE);
    for (unsigned i = 0; i < len; ++i) raw[(origin + i) & 255] = bytes[i];
    if (origin + len > 256) ++wrapped;
    kind = name;
    head = origin;
    ++modules;
    id4_rom_init(&rom, raw, 256);
    if (!jit_compile_rom(&jit, &rom) || !jit.fn) {
        fprintf(stderr, "Compile failed for ROM %u %s\n", modules, kind);
        exit(EXIT_FAILURE);
    }
    memset(choices, 0, sizeof choices);
    bool seen[257] = {false};
    unsigned count = 0, shortest = 257, longest = 0;
    for (unsigned i = 0; i < 8; ++i) {
        Id4State s = sample(origin, 0);
        if (i == 0) s = id4_state_zero();
        s.pc = (uint8_t)origin;
        if (i == 1) {
            s.regs = 65535;
            s.ram = UINT64_MAX;
        }
        for (unsigned f = 0; f < 16; ++f) {
            s.flags = (uint8_t)f;
            if (max_return) {
                Id4State ref = s;
                unsigned n = 0;
                do {
                    ref = advance(ref);
                    ++n;
                } while (ref.pc != origin && n < max_return);
                if (ref.pc != origin) {
                    fprintf(stderr, "Invalid return ROM %u after %u steps\n", modules, n);
                    exit(EXIT_FAILURE);
                }
                if (!seen[n]) ++count;
                seen[n] = true;
                if (n < shortest) shortest = n;
                if (n > longest) longest = n;
            }
            window(s, max_return ? max_return : 64);
        }
    }
    if (max_return) {
        if (count < 2) {
            fprintf(stderr, "Missing variable return ROM %u %s\n", modules, kind);
            exit(EXIT_FAILURE);
        }
        ++varying;
        if (shortest > 32) ++long_loops;
        printf("ROM %u %-10s head=%u return costs=%u range=%u..%u\n",
               modules, kind, head, count, shortest, longest);
        fflush(stdout);
    }
    if (sweep) {
        for (unsigned i = 0; i < 4096; ++i) {
            Id4State s = sample(origin, i >> 8);
            s.regs = (uint16_t)((s.regs & 0xff00U) | (i & 255U));
            s.ram = id4_set_ram(s.ram, 15, (uint8_t)(i >> 4));
            sparse(s, 63);
        }
    }
    for (unsigned i = 0; i < 4096; ++i)
        sparse(sample(i & 255, i >> 8), (unsigned)(draw() & 511));
    for (unsigned i = 0; i < 32; ++i)
        sparse(sample(origin, i), 16384 + (unsigned)(draw() & 2047));
    for (unsigned i = 0; i < 256; ++i) {
        uint8_t op = rom.bytes[i] >> 4;
        if (op != 13 && op != 14) continue;
        ++gates;
        if (choices[i] != 3) {
            fprintf(stderr, "Missing branch outcome ROM %u at %u\n", modules, i);
            exit(EXIT_FAILURE);
        }
        outcomes += 2;
    }
    jit_free(&jit);
}

static uint8_t data_op(void) {
    static const uint8_t pressure[] = {0x11,0x21,0x10,0x2f,0x77,0x88,0x50,0x5f,
                                       0xb0,0xc0,0xbf,0xcf,0xb7,0xc7,0xac,0x9f};
    uint64_t bits = draw();
    return (bits & 1) ? pressure[(bits >> 4) & 15] : (uint8_t)((bits >> 8) % 0xd0);
}

static void chain(unsigned blocks, unsigned origin) {
    uint8_t raw[256] = {0};
    for (unsigned i = 0; i < blocks; ++i) {
        uint8_t *p = raw + i * 8;
        p[0] = data_op();
        p[1] = (draw() & 1) ? 0xd4 : 0xe4;
        p[2] = data_op();
        p[4] = i ? 0xf8 : 0xfc;
        p[7] = data_op();
        if (draw() & 1) {
            p[3] = 0xf4;
            p[5] = (draw() & 1) ? 0xe2 : 0xd2;
            p[6] = data_op();
        } else {
            p[3] = 0xf3;
            p[5] = data_op();
            p[6] = (draw() & 1) ? 0xe2 : 0xd2;
        }
    }
    memcpy(raw, (const uint8_t[]){0x00,0xe4,0x00,0xf4,0xfc,0xd2,0x00,0x17}, 8);
    raw[8 * blocks] = 0xfc;
    exercise("chain", raw, 8 * blocks + 1, origin, 7 * blocks + 1, false);
}

int main(void) {
    static const uint8_t nested[] = {0xe3,0xcf,0xf4,0xd3,0x21,0xcf,0xbf,0xf9};
    static const uint8_t join[] = {0xd3,0x11,0xf2,0x21,0xe2,0xcf,0xbf,0xf9};
    static const uint8_t alias[] = {0x11,0xd4,0xcf,0xbf,0xe2,0xc0,0xb0,0xf9};
    static const uint8_t shift[] = {0x70,0xe3,0x6a,0xd3,0x10,0x8c,0xd2,0xcf,0xf8};
    static const uint8_t exit1[] = {0xd6,0x11,0xcf,0xe5,0xc0,0xfb,0xbf,0xf0,0xb0,0xf0};
    static const uint8_t exit2[] = {0xd4,0x21,0xe5,0xbc,0x73,0xcc,0xfa,0x9f,0xf0};
    static const uint8_t back[] = {0x11,0xd3,0x84,0xee,0x5e,0xeb,0xf1,0xf9};
    static const uint8_t recursive[] = {0xd0,0xb0,0xe3,0x11,0xfc,0x21,0xd0,0xf9};
    static const uint8_t next[] = {0xd1,0xe1,0x11,0xd2,0xc0,0xe2,0xcf,0xf9};
    exercise("nested", nested, sizeof nested, 0, 8, true);
    exercise("join", join, sizeof join, 252, 8, true);
    exercise("alias", alias, sizeof alias, 254, 8, true);
    exercise("shift", shift, sizeof shift, 7, 9, true);
    exercise("early", exit1, sizeof exit1, 250, 0, false);
    exercise("exit", exit2, sizeof exit2, 0, 0, false);
    exercise("back", back, sizeof back, 255, 0, false);
    exercise("self", recursive, sizeof recursive, 0, 0, false);
    exercise("next", next, sizeof next, 251, 8, true);
    static const unsigned blocks[] = {2,3,4,5,6,7,9,13,20,31};
    static const unsigned origins[] = {0,248,239,223,4,250,0,152,251,33};
    for (unsigned i = 0; i < sizeof blocks / sizeof *blocks; ++i)
        chain(blocks[i], origins[i]);
    for (unsigned i = 0; i < 5; ++i) {
        uint8_t raw[256];
        for (unsigned j = 0; j < 256; ++j) raw[j] = (uint8_t)draw();
        exercise("random", raw, 256, 0, 0, false);
    }
    printf("PASS %u ROMs, %u wrapping layouts, %u variable loops, %u always above 32 in samples\n",
            modules, wrapped, varying, long_loops);
    printf("PASS %" PRIu64 " starts, %" PRIu64 " final states including %" PRIu64
           " split calls, %" PRIu64 " scalar steps, %" PRIu64 " outcomes at %" PRIu64 " conditional sites\n",
            starts, comparisons, splits, reference_steps, outcomes, gates);
    return 0;
}
