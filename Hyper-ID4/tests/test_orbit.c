#include <assert.h>
#include <inttypes.h>
#include <stdio.h>
#include "../layer4/jit_compiler.h"

static Id4State expected(uint32_t x) {
    unsigned v = x & 15;
    return (Id4State){x, 0x4710 | v, 9, (v == 0) | ((x & 1) << 1) | ((x & 8) >> 1)};
}

int main(void) {
    FILE *fp = fopen("roms/lfsr32.rom", "rb");
    uint8_t bytes[256];
    assert(fp);
    size_t len = fread(bytes, 1, sizeof bytes, fp);
    assert(len == 86 && feof(fp));
    fclose(fp);
    Id4Rom rom;
    Id4JitModule module = {0};
    id4_rom_init(&rom, bytes, len);
    assert(jit_compile_rom(&module, &rom));
    Id4State cur = id4_state_zero();
    module.fn(&cur, 9);
    uint32_t x = 2;
    assert(id4_state_eq(cur, expected(x)));
    uint64_t rounds = 0;
    unsigned checks = 0;
    while (rounds < UINT32_MAX) {
        uint64_t n = UINT32_MAX - rounds;
        if (n > (1U << 20)) n = 1U << 20;
        for (uint64_t i = 0; i < n; ++i) {
            x = (x << 1) ^ ((x >> 31) * 0x00400007U);
            if (x == 2 && rounds+i+1 != UINT32_MAX) {
                fprintf(stderr,"Early reference recurrence at %" PRIu64 "\n", rounds+i+1);
                return 1;
            }
        }
        module.fn(&cur, n*59);
        rounds += n;
        if (!id4_state_eq(cur, expected(x))) {
            fprintf(stderr,"JIT mismatch after %" PRIu64 " rounds\n", rounds);
            return 1;
        }
        if (++checks % 512 == 0) {
            printf("rounds=%" PRIu64 " checkpoints=%u state=%08" PRIx32 "\n", rounds, checks, x);
            fflush(stdout);
        }
    }
    assert(x == 2 && checks == 4096);
    printf("PASS continuous JIT trajectory, %" PRIu64 " guest cycles plus 9 setup, 4096 state checks\n", rounds*59);
    jit_free(&module);
    return 0;
}
