#include "../include/hyper_id4.h"
#include <assert.h>
#include <stdio.h>

static void packing(void) {
    Id4State s = id4_state_zero();
    assert(!s.pc && !s.regs && !s.ram && !s.flags);
    assert(id4_mix64(0) == 0);
    for (int i = 0; i < 4; ++i) {
        s.regs = id4_set_reg(s.regs, i, 0x20 + i);
    }
    for (int i = 0; i < 16; ++i) {
        s.ram = id4_set_ram(s.ram, i, 0xf0 + i);
    }
    assert(s.ram == UINT64_C(0xfedcba9876543210));
    assert(s.regs == 0x3210);
    for (int i = 0; i < 4; ++i) assert(id4_get_reg(s, i) == i);
    for (int i = 0; i < 16; ++i) assert(id4_get_ram(s, i) == i);
    const uint8_t raw[] = {0x97, 0xa4, 0x11};
    Id4Rom rom;
    id4_rom_init(&rom, raw, sizeof raw);
    assert(rom.length == 3 && rom.bytes[3] == 0 && rom.bytes[255] == 0);
    s = id4_state_zero();
    for (size_t i = 0; i < sizeof raw; ++i) {
        Id4State t = id4_step(s, raw[i]);
        assert(id4_state_eq(t, id4_step_rom(s, &rom)));
        assert(id4_state_hash(t) == id4_state_hash(id4_step_rom(s, &rom)));
        s = t;
    }
    assert(s.pc == 3 && s.regs == 0x7e && s.flags == 12 && !s.ram);
    s.pc = 255;
    assert(id4_step_rom(s, &rom).pc == 0);
}

static void proposals(void) {
    TimeSkipOracle o;
    assert(oracle_init(&o));
    Id4State s = id4_state_zero();
    uint64_t period = 0, length = 0;
    uint8_t reg = 0, delta = 0;
    assert(!oracle_observe_and_check_cycle(&o, s, 1, &period));
    assert(oracle_observe_and_check_cycle(&o, s, 8, &period) && period == 7);
    assert(!oracle_check_affine_loop(&o, s, 1, &length, &reg, &delta));
    s.regs = 0x100;
    assert(oracle_check_affine_loop(&o, s, 4, &length, &reg, &delta));
    assert(length == 3 && reg == 2 && delta == 1);
    Id4Rom rom;
    const uint8_t raw[] = {0x91, 0xd2, 0xfe};
    id4_rom_init(&rom, raw, sizeof raw);
    Id4State batch[2] = {s};
    oracle_predict_batch(&o, &rom, batch, 1);
    SpecVerifyResult vr = verifier_check_speculative_batch(&rom, batch, 1, NULL);
    assert(!vr.all_matched && vr.committed_cycles == 1 && vr.first_miss_idx == 0);
    oracle_learn_transition(&o, &rom, vr.miss_input, vr.miss_actual);
    oracle_predict_batch(&o, &rom, batch, 1);
    assert(id4_state_eq(batch[1], id4_step_rom(s, &rom)));
    assert(verifier_check_speculative_batch(&rom, batch, 1, NULL).all_matched);
    oracle_reset_run(&o);
    assert(!o.pc_models[0].seen && !o.back_edges[0].valid && !o.branch_hist);
    assert(o.proposals_cycle == 1 && o.proposals_affine == 1);
    assert(o.online_updates == 1 && o.proposals_spec == 2);
    assert(!oracle_observe_and_check_cycle(&o, id4_state_zero(), 9, &period));
    oracle_free(&o);
    assert(!o.visits);
}

int main(void) {
    packing();
    proposals();
    puts("PASS public C helpers, nibble layout, predictor reset and transition correction");
    return 0;
}
