#include <inttypes.h>
#include <stdio.h>
#include "../layer4/jit_compiler.h"

int main(void) {
    uint8_t raw[256];
    FILE *fp = fopen("roms/lfsr32.rom", "rb");
    if (!fp) return 1;
    size_t len = fread(raw, 1, sizeof raw, fp);
    if (fclose(fp) || len != 86) return 1;
    Id4Rom rom;
    Id4JitModule jit = {0};
    id4_rom_init(&rom, raw, len);
    if (!jit_compile_rom(&jit, &rom)) return 1;
    Id4State s = id4_state_zero();
    jit.fn(&s, 9);
    uint32_t x = 2;
    for (uint64_t n = 0; n <= UINT32_MAX; ++n) {
        unsigned lo = x & 15;
        unsigned flags = (lo == 0) | ((lo & 1) << 1) | ((lo & 8) >> 1);
        if (s.ram != x || s.pc != 9 || s.regs != (0x4710 | lo) || s.flags != flags ||
            (n && ((x == 2) != (n == UINT32_MAX)))) {
            fprintf(stderr, "Mismatch at round %" PRIu64 ", PC %u, regs %04x, flags %u, RAM %016" PRIx64 ", reference %08" PRIx32 "\n",
                    n, s.pc, s.regs, s.flags, s.ram, x);
            jit_free(&jit);
            return 1;
        }
        if (n == UINT32_MAX) break;
        uint32_t feedback = x >> 31;
        x = (x << 1) ^ (feedback << 22) ^ (feedback << 2) ^ (feedback << 1) ^ feedback;
        jit.fn(&s, 59);
    }
    printf("PASS all 4,294,967,295 successive rounds plus setup, PC=%u regs=%04x flags=%u RAM=%016" PRIx64 "\n",
           s.pc, s.regs, s.flags, s.ram);
    jit_free(&jit);
    return 0;
}
