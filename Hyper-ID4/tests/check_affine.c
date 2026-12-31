#include "../layer2/verifier.h"
#include <assert.h>
#include <inttypes.h>
#include <stdio.h>

static uint64_t state = 777;
static uint64_t tested, accepted;
static VerifierStats stats;

static uint64_t sample(void) {
    state ^= state << 13;
    state ^= state >> 7;
    state ^= state << 17;
    return state;
}

static void exercise(Id4Rom *rom, unsigned d, unsigned s, unsigned f, unsigned v) {
    const uint8_t choices[] = {0, 0xd0, 0xe0, 0xf1};
    for (unsigned k = 2; k <= 9; k++) {
        for (unsigned cycles = 0; cycles <= k*17; cycles++) {
            Id4State a = {sample(), sample() & 65535, sample() & 255, f};
            a.regs = id4_set_reg(id4_set_reg(a.regs, s, 1), d, v);
            rom->bytes[a.pc] = 0x10 | (d << 2) | s;
            for (unsigned i = 1; i < k-1; i++) rom->bytes[(a.pc+i)&255] = choices[sample()%4];
            rom->bytes[(a.pc+k-1)&255] = 0xf0 | ((1-k)&15);
            Id4State b;
            uint64_t jump = 0;
            bool ok = verifier_certify_and_jump_affine(rom, a, k, d, 1, cycles, &b, &jump, &stats);
            ++tested;
            assert(ok == (d != s && v <= 13 && cycles >= k*2));
            if (ok) {
                ++accepted;
                assert(jump <= cycles && jump % k == 0 && jump >= 2*k);
                for (unsigned i = 0; i < jump; i++) a = id4_step_rom(a, rom);
                assert(id4_state_eq(a, b));
            }
        }
    }
}

int main(void) {
    Id4Rom rom = {0};
    for (unsigned d = 0; d < 4; d++)
        for (unsigned s = 0; s < 4; s++)
            for (unsigned f = 0; f < 16; f++)
                for (unsigned v = 0; v < 16; v++)
                    exercise(&rom, d, s, f, v);
    assert(stats.path_a_affine_certs_verified == accepted);
    printf("PASS %" PRIu64 " affine proposals, %" PRIu64 " accepted, all matched\n", tested, accepted);
    rom = (Id4Rom){0};
    Id4State a = id4_state_zero(), b = {0};
    uint64_t jump = 0;
    bool ok = verifier_certify_and_jump_cycle(&rom, a, 255, 10000, &b, &jump, &stats);
    assert(!ok && stats.path_a_proof_cycles == 255 && !stats.path_a_tail_cycles && !stats.path_a_cycles_jumped);
    ok = verifier_certify_and_jump_cycle(&rom, a, 256, 10000, &b, &jump, &stats);
    assert(ok && stats.path_a_proof_cycles == 511 && stats.path_a_tail_cycles == 16);
    assert(stats.path_a_cycles_jumped == 9984 && b.pc == 16 && jump == 10000);
    puts("PASS cycle and tail accounting");
}
