#include "verifier.h"
#include <stdlib.h>
#ifdef __AVX512F__
#include <immintrin.h>
#endif

bool verifier_certify_and_jump_cycle(const Id4Rom *rom, Id4State entry, uint64_t period,
                                     uint64_t remaining_cycles, Id4State *out_state,
                                     uint64_t *out_jumped, VerifierStats *stats) {
    if (!rom || period == 0 || period > 65536 || remaining_cycles < period) return false;

    Id4State cur = entry;
    for (uint64_t i = 0; i < period; i++) {
        cur = id4_step_rom(cur, rom);
    }
    if (stats) stats->path_a_proof_cycles += period;
    if (!id4_state_eq(cur, entry)) {
        if (stats) stats->path_a_cycle_certs_rejected++;
        return false;
    }

    uint64_t rem = remaining_cycles % period;
    cur = entry;
    for (uint64_t i = 0; i < rem; i++) {
        cur = id4_step_rom(cur, rom);
    }
    if (out_state) *out_state = cur;
    if (out_jumped) *out_jumped = remaining_cycles;
    if (stats) {
        stats->path_a_cycle_certs_verified++;
        stats->path_a_cycles_jumped += remaining_cycles - rem;
        stats->path_a_tail_cycles += rem;
    }
    return true;
}

bool verifier_certify_and_jump_affine(const Id4Rom *rom, Id4State entry, uint64_t loop_len,
                                      uint8_t reg_idx, uint8_t delta, uint64_t remaining_cycles,
                                      Id4State *out_state, uint64_t *out_jumped, VerifierStats *stats) {
    if (!rom || loop_len < 2 || loop_len > 64 || reg_idx >= 4 || delta != 1) return false;
    uint8_t add = rom->bytes[entry.pc];
    uint8_t src = add & 3U;
    if ((add >> 4) != 1 || ((add >> 2) & 3U) != reg_idx || src == reg_idx ||
        id4_get_reg(entry, src) != 1) return false;

    uint8_t start = id4_get_reg(entry, reg_idx);
    uint64_t nonwrapping = 15U - start;
    uint64_t iters = remaining_cycles / loop_len;
    if (iters > nonwrapping) iters = nonwrapping;
    if (iters < 2) return false;

    Id4State last = entry;
    last.regs = id4_set_reg(entry.regs, reg_idx, (uint8_t)(start + iters - 1));
    last = id4_step(last, add);
    for (uint64_t i = 1; i < loop_len; i++) {
        uint8_t instr = rom->bytes[last.pc];
        uint8_t op = instr >> 4;
        if (op != 0 && op < 13) return false;
        last = id4_step(last, instr);
    }
    if (last.pc != entry.pc) return false;

    uint64_t advanced = iters * loop_len;
    if (out_state) *out_state = last;
    if (out_jumped) *out_jumped = advanced;
    if (stats) {
        stats->path_a_affine_certs_verified++;
        stats->path_a_affine_cycles_jumped += advanced;
    }
    return true;
}

void verifier_step16_avx512(const Id4Rom *rom, const Id4State in[16], Id4State out[16]) {
#ifdef __AVX512F__
    uint32_t a_pc[16], a_regs[16], a_flags[16], a_instr[16], a_ldval[16];
    for (int i = 0; i < 16; i++) {
        a_pc[i] = in[i].pc;
        a_regs[i] = in[i].regs;
        a_flags[i] = in[i].flags;
        uint8_t ins = rom->bytes[in[i].pc];
        a_instr[i] = ins;
        a_ldval[i] = (uint32_t)((in[i].ram >> (4 * (ins & 0xFU))) & 0xFULL);
    }

    __m512i v_pc    = _mm512_loadu_si512((const __m512i *)a_pc);
    __m512i v_regs  = _mm512_loadu_si512((const __m512i *)a_regs);
    __m512i v_flags = _mm512_loadu_si512((const __m512i *)a_flags);
    __m512i v_instr = _mm512_loadu_si512((const __m512i *)a_instr);
    __m512i v_ldval = _mm512_loadu_si512((const __m512i *)a_ldval);

    __m512i v_15 = _mm512_set1_epi32(15);
    __m512i v_8  = _mm512_set1_epi32(8);
    __m512i v_1  = _mm512_set1_epi32(1);
    __m512i v_0  = _mm512_setzero_si512();

    __m512i v_op = _mm512_srli_epi32(v_instr, 4);
    __m512i v_x  = _mm512_and_si512(v_instr, v_15);
    __m512i v_d  = _mm512_srli_epi32(v_x, 2);
    __m512i v_s  = _mm512_and_si512(v_x, _mm512_set1_epi32(3));

    __m512i v_dshift = _mm512_slli_epi32(v_d, 2);
    __m512i v_sshift = _mm512_slli_epi32(v_s, 2);
    __m512i v_a = _mm512_and_si512(_mm512_srlv_epi32(v_regs, v_dshift), v_15);
    __m512i v_b = _mm512_and_si512(_mm512_srlv_epi32(v_regs, v_sshift), v_15);

    __mmask16 m_add = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(1));
    __mmask16 m_sub = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(2));
    __mmask16 m_and = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(3));
    __mmask16 m_or  = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(4));
    __mmask16 m_xor = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(5));
    __mmask16 m_not = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(6));
    __mmask16 m_shl = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(7));
    __mmask16 m_shr = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(8));
    __mmask16 m_ldi = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(9));
    __mmask16 m_mov = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(10));
    __mmask16 m_ld  = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(11));
    __mmask16 m_st  = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(12));
    __mmask16 m_bz  = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(13));
    __mmask16 m_bc  = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(14));
    __mmask16 m_jmp = _mm512_cmpeq_epi32_mask(v_op, _mm512_set1_epi32(15));

    __m512i v_rhs = _mm512_mask_xor_epi32(v_b, m_sub, v_b, v_15);
    __m512i v_cin = _mm512_mask_blend_epi32(m_sub, v_0, v_1);
    __m512i v_sum = _mm512_add_epi32(_mm512_add_epi32(v_a, v_rhs), v_cin);
    __m512i v_ov  = _mm512_and_si512(
        _mm512_andnot_si512(_mm512_xor_si512(v_a, v_rhs), _mm512_xor_si512(v_a, v_sum)), v_8);
    __mmask16 m_carry_add = _mm512_cmpge_epu32_mask(v_sum, _mm512_set1_epi32(16));
    __m512i v_f_addsub = _mm512_or_si512(_mm512_mask_blend_epi32(m_carry_add, v_0, _mm512_set1_epi32(2)), v_ov);

    __m512i v_res = v_0;
    v_res = _mm512_mask_blend_epi32(m_add | m_sub, v_res, v_sum);
    v_res = _mm512_mask_blend_epi32(m_and, v_res, _mm512_and_si512(v_a, v_b));
    v_res = _mm512_mask_blend_epi32(m_or,  v_res, _mm512_or_si512(v_a, v_b));
    v_res = _mm512_mask_blend_epi32(m_xor, v_res, _mm512_xor_si512(v_a, v_b));
    v_res = _mm512_mask_blend_epi32(m_not, v_res, _mm512_xor_si512(v_15, v_a));
    v_res = _mm512_mask_blend_epi32(m_shl, v_res, _mm512_slli_epi32(v_a, 1));
    v_res = _mm512_mask_blend_epi32(m_shr, v_res, _mm512_srli_epi32(v_a, 1));
    v_res = _mm512_mask_blend_epi32(m_ld,  v_res, v_ldval);

    __m512i v_f = v_flags;
    v_f = _mm512_mask_blend_epi32(m_add | m_sub, v_f, v_f_addsub);
    __m512i v_f_shl = _mm512_or_si512(_mm512_and_si512(v_flags, v_8), _mm512_srli_epi32(_mm512_and_si512(v_a, v_8), 2));
    __m512i v_f_shr = _mm512_or_si512(_mm512_and_si512(v_flags, v_8), _mm512_slli_epi32(_mm512_and_si512(v_a, v_1), 1));
    v_f = _mm512_mask_blend_epi32(m_shl, v_f, v_f_shl);
    v_f = _mm512_mask_blend_epi32(m_shr, v_f, v_f_shr);

    __mmask16 m_wrf = m_add | m_sub | m_and | m_or | m_xor | m_not | m_shl | m_shr | m_ld;
    __m512i v_val = _mm512_and_si512(v_res, v_15);
    __m512i v_wr_shift = _mm512_mask_blend_epi32(m_ld, v_dshift, v_0);
    __m512i v_wr_mask  = _mm512_sllv_epi32(v_15, v_wr_shift);
    __m512i v_regs_wrf = _mm512_or_si512(_mm512_andnot_si512(v_wr_mask, v_regs), _mm512_sllv_epi32(v_val, v_wr_shift));

    __m512i v_regs_ldi = _mm512_or_si512(_mm512_andnot_si512(v_15, v_regs), v_x);
    __m512i v_mov_mask = _mm512_sllv_epi32(v_15, v_dshift);
    __m512i v_regs_mov = _mm512_or_si512(_mm512_andnot_si512(v_mov_mask, v_regs), _mm512_sllv_epi32(v_b, v_dshift));

    __m512i v_new_regs = v_regs;
    v_new_regs = _mm512_mask_blend_epi32(m_wrf, v_new_regs, v_regs_wrf);
    v_new_regs = _mm512_mask_blend_epi32(m_ldi, v_new_regs, v_regs_ldi);
    v_new_regs = _mm512_mask_blend_epi32(m_mov, v_new_regs, v_regs_mov);

    __mmask16 m_is_zero = _mm512_cmpeq_epi32_mask(v_val, v_0);
    __m512i v_zbit = _mm512_mask_blend_epi32(m_is_zero, v_0, v_1);
    __m512i v_nbit = _mm512_srli_epi32(_mm512_and_si512(v_val, v_8), 1);
    __m512i v_final_f = _mm512_or_si512(_mm512_or_si512(_mm512_and_si512(v_f, _mm512_set1_epi32(10)), v_zbit), v_nbit);
    __m512i v_new_flags = _mm512_mask_blend_epi32(m_wrf, v_flags, v_final_f);

    __mmask16 m_fz = _mm512_test_epi32_mask(v_flags, v_1);
    __mmask16 m_fc = _mm512_test_epi32_mask(v_flags, _mm512_set1_epi32(2));
    __mmask16 m_take = m_jmp | (m_bz & m_fz) | (m_bc & m_fc);
    __mmask16 m_neg = _mm512_cmpge_epu32_mask(v_x, v_8);
    __m512i v_rel = _mm512_mask_sub_epi32(v_x, m_neg, v_x, _mm512_set1_epi32(16));
    __m512i v_delta = _mm512_mask_blend_epi32(m_take, v_1, v_rel);
    __m512i v_new_pc = _mm512_and_si512(_mm512_add_epi32(v_pc, v_delta), _mm512_set1_epi32(255));

    uint32_t o_pc[16], o_regs[16], o_flags[16];
    _mm512_storeu_si512((__m512i *)o_pc, v_new_pc);
    _mm512_storeu_si512((__m512i *)o_regs, v_new_regs);
    _mm512_storeu_si512((__m512i *)o_flags, v_new_flags);

    for (int i = 0; i < 16; i++) {
        uint64_t ram = in[i].ram;
        if (m_st & (1U << i)) {
            uint8_t addr = (uint8_t)(a_instr[i] & 0xFU);
            ram = id4_set_ram(ram, addr, (uint8_t)(a_regs[i] & 0xFU));
        }
        out[i].ram = ram;
        out[i].regs = (uint16_t)o_regs[i];
        out[i].pc = (uint8_t)o_pc[i];
        out[i].flags = (uint8_t)o_flags[i];
    }
#else
    for (int i = 0; i < 16; i++) {
        out[i] = id4_step_rom(in[i], rom);
    }
#endif
}

SpecVerifyResult verifier_check_speculative_batch(const Id4Rom *rom, const Id4State *pred,
                                                  uint32_t k, VerifierStats *stats) {
    SpecVerifyResult res;
    memset(&res, 0, sizeof(res));
    if (!rom || !pred || k == 0) return res;

    Id4State stack_actual[256];
    uint8_t stack_ok[256];
    Id4State *actual = (k <= 256) ? stack_actual : (Id4State *)malloc(k * sizeof(Id4State));
    uint8_t *ok = (k <= 256) ? stack_ok : (uint8_t *)malloc(k * sizeof(uint8_t));

    uint32_t n_chunks = k / 16;
#ifdef _OPENMP
#pragma omp parallel for schedule(static) if(n_chunks >= 4)
#endif
    for (int c = 0; c < (int)n_chunks; c++) {
        uint32_t base = (uint32_t)c * 16;
        verifier_step16_avx512(rom, &pred[base], &actual[base]);
        for (uint32_t j = 0; j < 16; j++) {
            ok[base + j] = id4_state_eq(actual[base + j], pred[base + j + 1]) ? 1 : 0;
        }
    }
#ifdef __AVX512F__
    if (stats) stats->path_b_avx512_chunks += n_chunks;
#endif

    for (uint32_t i = n_chunks * 16; i < k; i++) {
        actual[i] = id4_step_rom(pred[i], rom);
        ok[i] = id4_state_eq(actual[i], pred[i + 1]) ? 1 : 0;
    }

    uint32_t first_miss = k;
    for (uint32_t i = 0; i < k; i++) {
        if (!ok[i]) {
            first_miss = i;
            break;
        }
    }

    if (stats) {
        stats->path_b_batches++;
        stats->path_b_predictions_total += k;
    }

    if (first_miss == k) {
        res.all_matched = true;
        res.committed_cycles = k;
        res.final_state = pred[k];
        if (stats) stats->path_b_predictions_hit += k;
    } else {
        res.all_matched = false;
        res.first_miss_idx = first_miss;
        res.committed_cycles = (uint64_t)first_miss + 1;
        res.final_state = actual[first_miss];
        res.miss_input = pred[first_miss];
        res.miss_predicted = pred[first_miss + 1];
        res.miss_actual = actual[first_miss];
        if (stats) {
            stats->path_b_predictions_hit += first_miss;
            stats->path_b_rollbacks++;
        }
    }

    if (k > 256) {
        free(actual);
        free(ok);
    }
    return res;
}
