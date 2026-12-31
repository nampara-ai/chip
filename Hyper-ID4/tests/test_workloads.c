#include <assert.h>
#include <stdio.h>
#include "../layer4/jit_compiler.h"

static Id4Rom rom;
static Id4JitModule module;
static unsigned long trials;

static void load(const char *path) {
    uint8_t bytes[256];
    FILE *fp = fopen(path, "rb");
    assert(fp);
    size_t n = fread(bytes, 1, sizeof bytes, fp);
    assert(n && feof(fp) && !ferror(fp));
    fclose(fp);
    id4_rom_init(&rom, bytes, n);
    assert(jit_compile_rom(&module, &rom));
}

static void check(Id4State start, unsigned cost, Id4State expected) {
    Id4State got = start;
    for (unsigned i = 0; i < cost; ++i) {
        got = id4_step_rom(got, &rom);
        if (i+1 < cost) assert(got.pc != start.pc);
    }
    assert(id4_state_eq(got, expected));
    module.fn(&start, cost);
    assert(id4_state_eq(start, expected));
    ++trials;
}

static uint8_t flags(unsigned v) {
    return v == 0 ? 3 : v == 8 ? 12 : v > 8 ? 4 : 0;
}

static void counter12(void) {
    load("roms/counter12.rom");
    unsigned total = 0;
    for (unsigned i = 0; i < 4096; ++i) {
        unsigned v = (i+1) & 4095;
        unsigned digit = (v & 15) ? v & 15 : (v & 255) ? ((v >> 4) & 15) : (v >> 8);
        unsigned cost = (v & 15) ? 3 : (v & 255) ? 5 : 6;
        check((Id4State){0, 4096+i, 3, i & 15}, cost, (Id4State){0, 4096+v, 3, flags(digit)});
        total += cost;
    }
    assert(total == 12816);
    jit_free(&module);
}

static void ram64(void) {
    load("roms/ram64.rom");
    for (unsigned i = 0; i <= 16; ++i) {
        uint64_t mask = i == 16 ? UINT64_MAX : (UINT64_C(1) << (i*4)) - 1;
        for (unsigned j = 0; j < 4096; ++j) {
            uint64_t x = id4_mix64(4096*i + j) | mask;
            if (i < 16) x = (x & ~(UINT64_C(15) << (i*4))) | ((uint64_t)(j%15) << (i*4));
            unsigned cost = i >= 15 ? 79 : (i+1)*5;
            unsigned digit = i == 16 ? 0 : ((x+1) >> (4*i)) & 15;
            check((Id4State){x, 4096+(j&15), 2, (j>>4)&15}, cost,
                  (Id4State){x+1, 4096+digit, 2, flags(digit)});
        }
    }
    jit_free(&module);
}

static Id4State shift_state(uint32_t word) {
    unsigned lo = word & 15;
    return (Id4State){word, 0x4710+lo, 9, (lo==0) + 2*(lo&1) + 4*(lo>=8)};
}

static void lfsr32(void) {
    load("roms/lfsr32.rom");
    for (unsigned i = 0; i < 65536; i++) {
        uint32_t x = i < 32 ? UINT32_C(1) << i : (uint32_t)id4_mix64(i);
        uint32_t y = (x << 1) ^ ((x >> 31) * 0x00400007U);
        check(shift_state(x), 59, shift_state(y));
    }
    jit_free(&module);
}

int main(void) {
    counter12();
    ram64();
    lfsr32();
    printf("PASS %lu scalar and JIT round checks including all 4096 counts, all carry depths and LFSR basis vectors\n", trials);
    return 0;
}
