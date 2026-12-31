#include <inttypes.h>
#include <stdio.h>
#include "../layer4/jit_compiler.h"

static uint64_t seed = UINT64_C(0x4350552d49443433);
static uint64_t checks;
static unsigned modules;

static uint64_t sample(void) {
    seed += UINT64_C(0x9e3779b97f4a7c15);
    return id4_mix64(seed);
}

static Id4State initial(uint8_t pc, uint8_t flags) {
    Id4State state = id4_state_zero();
    state.pc = pc;
    state.flags = flags;
    state.regs = (uint16_t)sample();
    state.ram = sample();
    return state;
}

static void dump(const char *name, Id4State s) {
    fprintf(stderr, "%s pc=%u regs=%04x flags=%x ram=%016" PRIx64 "\n",
            name, s.pc, s.regs, s.flags, s.ram);
}

static bool check(const Id4Rom *rom, Id4JitFn fn, Id4State start, uint64_t cycles, Id4State want) {
    Id4State got = start;
    fn(&got, cycles);
    ++checks;
    if (id4_state_eq(got, want)) return true;
    fprintf(stderr, "JIT mismatch ROM %u length=%u hash=%016" PRIx64 " op=%02x cycles=%" PRIu64 "\n",
            modules, rom->length, rom->hash, rom->bytes[start.pc], cycles);
    dump("input", start);
    dump("expected", want);
    dump("actual", got);
    return false;
}

static bool check_encodings(const Id4Rom *rom, Id4JitFn fn) {
    for (unsigned pc = 0; pc < 256; ++pc) {
        unsigned op = rom->bytes[pc];
        for (unsigned bits = 0; bits < 4096; ++bits) {
            Id4State s = initial((uint8_t)pc, (uint8_t)(bits >> 8));
            s.regs = id4_set_reg(s.regs, (op >> 2) & 3, (bits >> 4) & 15);
            s.regs = id4_set_reg(s.regs, op & 3, bits & 15);
            if (!check(rom, fn, s, 1, id4_step_rom(s, rom))) return false;
        }
    }
    return true;
}

static bool check_runs(const Id4Rom *rom, Id4JitFn fn) {
    static const uint32_t stops[] = {
        0, 1, 2, 3, 7, 8, 9, 15, 16, 17, 23, 24, 25, 31, 32, 33,
        47, 48, 49, 63, 64, 65, 95, 96, 97, 127, 128, 129, 255, 256, 257
    };
    for (unsigned i = 0; i <= 4096; ++i) {
        Id4State start = i == 0 ? id4_state_zero() : initial((uint8_t)(i-1), (uint8_t)((i-1) >> 8));
        Id4State want = start;
        uint32_t done = 0;
        for (size_t j = 0; j < sizeof(stops)/sizeof(stops[0]); ++j) {
            while (done < stops[j]) {
                want = id4_step_rom(want, rom);
                ++done;
            }
            if (!check(rom, fn, start, done, want)) return false;
        }
        uint32_t limit = i == 0 ? 1000003U : 258U + (uint32_t)(sample() % 1024U);
        while (done < limit) {
            want = id4_step_rom(want, rom);
            ++done;
        }
        if (!check(rom, fn, start, done, want)) return false;
    }
    return true;
}

static bool run(const uint8_t *data, size_t len, bool all_encodings) {
    Id4Rom rom;
    Id4JitModule jit = {0};
    id4_rom_init(&rom, data, len);
    ++modules;
    if (!jit_compile_rom(&jit, &rom) || !jit.fn) {
        fprintf(stderr, "JIT compilation failed for ROM %u length=%zu\n", modules, len);
        return false;
    }
    bool ok = (!all_encodings || check_encodings(&rom, jit.fn)) && check_runs(&rom, jit.fn);
    jit_free(&jit);
    return ok;
}

int main(void) {
    static const uint8_t counter[] = {0x91,0xac,0x90,0x13,0xd2,0xfe,0x17,0xd2,0xfb,0x1b,0xf9};
    static const uint8_t ram_counter[] = {0x91,0xa4,0xbf,0x11,0xcf,0xe2,0xfc,0xb0,0x11,0xc0,0xf8};
    static const uint8_t halt[] = {0xf0};
    static const size_t lengths[] = {17, 33, 93, 191, 255, 256};
    uint8_t raw[256];
    for (unsigned i = 0; i < 256; ++i) raw[i] = (uint8_t)i;
    if (!run(raw, sizeof(raw), true) || !run(counter, sizeof(counter), false) ||
        !run(ram_counter, sizeof(ram_counter), false) || !run(halt, sizeof(halt), false)) return 1;
    for (unsigned i = 0; i < 256; ++i) raw[i] = (uint8_t)(sample() % 0xd0);
    if (!run(raw, sizeof(raw), false)) return 1;
    for (size_t i = 0; i < sizeof(lengths)/sizeof(lengths[0]); ++i) {
        for (size_t j = 0; j < lengths[i]; ++j) raw[j] = (uint8_t)sample();
        if (lengths[i] == 256) {
            raw[0] = 0xd8;
            raw[1] = 0xef;
            raw[254] = 0xf7;
            raw[255] = 0xe2;
        }
        if (!run(raw, lengths[i], false)) return 1;
    }
    printf("PASS test_jit: %" PRIu64 " states, %u ROMs, all 256 instruction encodings\n", checks, modules);
    return 0;
}
