#ifndef HYPER_ID4_VERIFIER_H
#define HYPER_ID4_VERIFIER_H

#include <stdbool.h>
#include <stdint.h>
#include "../include/id4_state.h"

typedef struct {
    uint64_t committed_cycles;
    Id4State final_state;
    bool all_matched;
    uint32_t first_miss_idx;
    Id4State miss_input;
    Id4State miss_predicted;
    Id4State miss_actual;
} SpecVerifyResult;

typedef struct {
    uint64_t path_a_cycle_certs_verified;
    uint64_t path_a_cycle_certs_rejected;
    uint64_t path_a_cycles_jumped;
    uint64_t path_a_tail_cycles;
    uint64_t path_a_proof_cycles;
    uint64_t path_a_affine_certs_verified;
    uint64_t path_a_affine_cycles_jumped;
    uint64_t path_b_batches;
    uint64_t path_b_avx512_chunks;
    uint64_t path_b_predictions_total;
    uint64_t path_b_predictions_hit;
    uint64_t path_b_rollbacks;
} VerifierStats;


bool verifier_certify_and_jump_cycle(const Id4Rom *rom, Id4State entry, uint64_t period,
                                     uint64_t remaining_cycles, Id4State *out_state,
                                     uint64_t *out_jumped, VerifierStats *stats);


bool verifier_certify_and_jump_affine(const Id4Rom *rom, Id4State entry, uint64_t loop_len,
                                      uint8_t reg_idx, uint8_t delta, uint64_t remaining_cycles,
                                      Id4State *out_state, uint64_t *out_jumped, VerifierStats *stats);


SpecVerifyResult verifier_check_speculative_batch(const Id4Rom *rom, const Id4State *pred,
                                                  uint32_t k, VerifierStats *stats);


void verifier_step16_avx512(const Id4Rom *rom, const Id4State in[16], Id4State out[16]);

#endif
