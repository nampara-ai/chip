#include "../layer2/verifier.h"
#include <assert.h>
#include <inttypes.h>
#include <stdio.h>

static uint64_t state = 777;

static uint64_t sample(void) {
    state ^= state << 13;
    state ^= state >> 7;
    state ^= state << 17;
    return state;
}

int main(void) {
    Id4Rom rom;
    uint8_t raw[256];
    Id4State pred[258];
    uint64_t cases = 0, transitions = 0;
    VerifierStats stats = {0};
    for (unsigned k = 1; k <= 257; k++) {
        for (unsigned miss = 0; miss <= k; miss++) {
            for (int i = 0; i < 256; i++) raw[i] = sample() & 255;
            id4_rom_init(&rom, raw, 256);
            pred[0] = (Id4State){sample(), sample() & 65535, sample() & 255, sample() & 15};
            for (unsigned i = 0; i < k; i++) pred[i+1] = id4_step_rom(pred[i], &rom);
            Id4State want = pred[miss == k ? k : miss+1];
            if (miss < k) {
                switch (sample() % 4) {
                    case 0: pred[miss+1].ram ^= 1ULL << (sample() % 64); break;
                    case 1: pred[miss+1].flags ^= 1 << (sample() % 4); break;
                    case 2: pred[miss+1].regs ^= 1 << (sample() % 16); break;
                    case 3: pred[miss+1].pc ^= 1 << (sample() % 8); break;
                }
            }
            SpecVerifyResult row = verifier_check_speculative_batch(&rom, pred, k, &stats);
            assert(id4_state_eq(row.final_state, want));
            assert(row.committed_cycles == (miss == k ? k : miss+1));
            assert(row.all_matched == (miss == k));
            if (miss < k) assert(row.first_miss_idx == miss);
            ++cases;
            transitions += k;
        }
    }
#ifdef __AVX512F__
    assert(stats.path_b_avx512_chunks == 342000);
#else
    assert(!stats.path_b_avx512_chunks);
#endif
    printf("PASS %" PRIu64 " cases, %" PRIu64 " transitions, %" PRIu64 " AVX-512 chunks\n",
           cases, transitions, stats.path_b_avx512_chunks);
}
