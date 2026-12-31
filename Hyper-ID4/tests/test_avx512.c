#include <inttypes.h>
#include <assert.h>
#include <stdio.h>
#include <stdint.h>
#include "../include/id4_state.h"
#include "../layer2/verifier.h"

static uint64_t rng_state = 0x123456789abcdef0ULL;
static uint64_t xorshift64(void) {
    uint64_t x = rng_state;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    rng_state = x;
    return x;
}

int main(void) {

    Id4Rom rom;
    uint8_t raw[256];
    for (int i = 0; i < 256; i++) raw[i] = (uint8_t)i;
    id4_rom_init(&rom, raw, 256);

    Id4State in[16], out_vec[16];
    uint64_t checked = 0;

    for (int batch = 0; batch < 10000; batch++) {
        for (int i = 0; i < 16; i++) {
            in[i].ram = xorshift64();
            in[i].regs = (uint16_t)(xorshift64() & 0xFFFFU);
            in[i].pc = (uint8_t)((batch * 16 + i) & 255);
            in[i].flags = (uint8_t)(xorshift64() & 0xFU);
        }
        verifier_step16_avx512(&rom, in, out_vec);
        for (int i = 0; i < 16; i++) {
            Id4State want = id4_step_rom(in[i], &rom);
            if (!id4_state_eq(out_vec[i], want)) {
                fprintf(stderr, "AVX-512 MISMATCH op=0x%02x in=(pc=%u regs=0x%04x f=%u) got=(pc=%u regs=0x%04x f=%u) want=(pc=%u regs=0x%04x f=%u)\n",
                        rom.bytes[in[i].pc], in[i].pc, in[i].regs, in[i].flags,
                        out_vec[i].pc, out_vec[i].regs, out_vec[i].flags,
                        want.pc, want.regs, want.flags);
                return 1;
            }
            checked++;
        }
    }
#ifdef __AVX512F__
    const char *mode = "AVX-512";
#else
    const char *mode = "scalar fallback";
#endif
    printf("PASS test_avx512 (%s): %" PRIu64 " transitions across all 256 opcodes matched scalar 100%%\n", mode, checked);
    return 0;
}
