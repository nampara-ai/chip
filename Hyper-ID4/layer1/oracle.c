#include "oracle.h"
#include <math.h>
#include <stdlib.h>

static void init_gbdt(TimeSkipOracle *o) {
    const uint8_t feats[ORACLE_GBDT_TREES] = {
        3, 3, 3, 3, 0, 1, 2, 9, 9, 9, 7, 7,
        4, 5, 6, 8, 8, 3, 3, 0, 1, 9, 7, 3
    };
    const uint8_t thresh[ORACLE_GBDT_TREES] = {
        0, 0, 0, 0, 0, 0, 13, 3, 4, 5, 1, 3,
        0, 0, 0, 64, 128, 0, 0, 0, 0, 4, 0, 0
    };
    for (int i = 0; i < ORACLE_GBDT_TREES; i++) {
        o->branch_gbdt[i].feat_idx = feats[i];
        o->branch_gbdt[i].threshold = thresh[i];
        o->branch_gbdt[i].left_weight = 0.0;
        o->branch_gbdt[i].right_weight = 0.0;
    }
    o->gbdt_lr = 0.6;
}

static inline void extract_branch_features(Id4State s, uint8_t instr, uint8_t bhist, int8_t pc_bias, uint8_t f[10]) {
    uint8_t op = (uint8_t)(instr >> 4);
    uint8_t z = (uint8_t)(s.flags & 1U);
    uint8_t c = (uint8_t)((s.flags >> 1) & 1U);
    f[0] = z;
    f[1] = c;
    f[2] = op;
    f[3] = (op == 13U) ? z : c;
    f[4] = id4_get_reg(s, 0);
    f[5] = id4_get_reg(s, 1);
    f[6] = id4_get_reg(s, 2);
    f[7] = (uint8_t)(bhist & 0xFU);
    f[8] = s.pc;
    f[9] = (uint8_t)(pc_bias + 4);
}

static inline double gbdt_predict_prob(const TimeSkipOracle *o, const uint8_t f[10]) {
    double logit = 0.0;
    for (int i = 0; i < ORACLE_GBDT_TREES; i++) {
        const GbdtStump *st = &o->branch_gbdt[i];
        logit += (f[st->feat_idx] <= st->threshold) ? st->left_weight : st->right_weight;
    }
    if (logit > 12.0) return 0.999994;
    if (logit < -12.0) return 0.000006;
    return 1.0 / (1.0 + exp(-logit));
}

static void gbdt_update_online(TimeSkipOracle *o, const uint8_t f[10], int target_taken) {
    double p = gbdt_predict_prob(o, f);
    double grad = (double)target_taken - p;
    double step = o->gbdt_lr * grad / (double)ORACLE_GBDT_TREES;
    for (int i = 0; i < ORACLE_GBDT_TREES; i++) {
        GbdtStump *st = &o->branch_gbdt[i];
        if (f[st->feat_idx] <= st->threshold) {
            st->left_weight += step;
        } else {
            st->right_weight += step;
        }
    }
}

bool oracle_init(TimeSkipOracle *o) {
    if (!o) return false;
    memset(o, 0, sizeof(*o));
    o->visit_cap = ORACLE_VISIT_CAP;
    o->visits = (VisitEntry *)calloc(o->visit_cap, sizeof(VisitEntry));
    if (!o->visits) return false;
    init_gbdt(o);
    return true;
}

void oracle_free(TimeSkipOracle *o) {
    if (o && o->visits) {
        free(o->visits);
        o->visits = NULL;
    }
}

void oracle_reset_run(TimeSkipOracle *o) {
    if (!o) return;
    if (o->visits) memset(o->visits, 0, o->visit_cap * sizeof(VisitEntry));
    memset(o->pc_models, 0, sizeof(o->pc_models));
    memset(o->back_edges, 0, sizeof(o->back_edges));
    o->branch_hist = 0;
    init_gbdt(o);
}

bool oracle_observe_and_check_cycle(TimeSkipOracle *o, Id4State s, uint64_t cycle, uint64_t *out_period) {
    if (!o || !o->visits) return false;
    size_t mask = o->visit_cap - 1;
    size_t idx = (size_t)id4_state_hash(s) & mask;
    for (size_t probe = 0; probe < 16; probe++) {
        VisitEntry *e = &o->visits[(idx + probe) & mask];
        if (!e->occupied) {
            e->state = s;
            e->cycle = cycle;
            e->occupied = 1;
            return false;
        }
        if (id4_state_eq(e->state, s)) {
            if (cycle > e->cycle) {
                uint64_t period = cycle - e->cycle;
                e->cycle = cycle;
                if (out_period) *out_period = period;
                o->proposals_cycle++;
                return true;
            }
            return false;
        }
    }
    o->visits[idx].state = s;
    o->visits[idx].cycle = cycle;
    o->visits[idx].occupied = 1;
    return false;
}

bool oracle_check_affine_loop(TimeSkipOracle *o, Id4State s, uint64_t cycle,
                              uint64_t *out_loop_len, uint8_t *out_reg_idx, uint8_t *out_delta) {
    if (!o) return false;
    BackEdgeTrack *bt = &o->back_edges[s.pc];
    if (bt->valid && cycle > bt->last_cycle && (cycle - bt->last_cycle) <= 64) {
        uint64_t loop_len = cycle - bt->last_cycle;
        if (s.ram == bt->last_state.ram) {
            int changed_count = 0;
            uint8_t changed_reg = 0;
            uint8_t delta = 0;
            for (int r = 0; r < 4; r++) {
                uint8_t old_v = id4_get_reg(bt->last_state, r);
                uint8_t new_v = id4_get_reg(s, r);
                if (old_v != new_v) {
                    changed_count++;
                    changed_reg = (uint8_t)r;
                    delta = (uint8_t)((new_v - old_v) & 0xFU);
                }
            }
            bt->last_cycle = cycle;
            bt->last_state = s;
            if (changed_count == 1 && delta != 0) {
                if (out_loop_len) *out_loop_len = loop_len;
                if (out_reg_idx) *out_reg_idx = changed_reg;
                if (out_delta) *out_delta = delta;
                o->proposals_affine++;
                return true;
            }
            return false;
        }
    }
    bt->valid = 1;
    bt->loop_pc = s.pc;
    bt->last_cycle = cycle;
    bt->last_state = s;
    return false;
}

static Id4State oracle_predict_one(const TimeSkipOracle *o, const Id4Rom *rom, Id4State s, uint8_t *bhist) {
    uint8_t instr = rom->bytes[s.pc];
    const PcModel *pm = &o->pc_models[s.pc];
    Id4State next = s;

    if (!pm->seen) {
        uint8_t op = (uint8_t)(instr >> 4);
        uint8_t x = (uint8_t)(instr & 0xFU);
        if (op == 15U) {
            int delta = (x < 8U) ? (int)x : (int)x - 16;
            next.pc = (uint8_t)((s.pc + delta) & 255);
        } else {
            next.pc = (uint8_t)((s.pc + 1) & 255);
        }
        return next;
    }

    uint8_t a = id4_get_reg(s, pm->dst);
    uint8_t b = id4_get_reg(s, pm->src);
    uint8_t f = s.flags;
    uint8_t res = 0;
    bool update_rf = false;
    int delta = 1;

    switch (pm->kind) {
        case PC_RULE_NOP:
            break;
        case PC_RULE_ADD: {
            res = (uint8_t)(a + b);
            uint8_t ov = (uint8_t)((~(a ^ b) & (a ^ res)) & 8U);
            f = (uint8_t)((res >= 16U ? 2U : 0U) | ov);
            update_rf = true;
            break;
        }
        case PC_RULE_SUB: {
            uint8_t rhs = (uint8_t)(b ^ 15U);
            res = (uint8_t)(a + rhs + 1U);
            uint8_t ov = (uint8_t)((~(a ^ rhs) & (a ^ res)) & 8U);
            f = (uint8_t)((res >= 16U ? 2U : 0U) | ov);
            update_rf = true;
            break;
        }
        case PC_RULE_AND: res = (uint8_t)(a & b); update_rf = true; break;
        case PC_RULE_OR:  res = (uint8_t)(a | b); update_rf = true; break;
        case PC_RULE_XOR: res = (uint8_t)(a ^ b); update_rf = true; break;
        case PC_RULE_NOT: res = (uint8_t)(15U ^ a); update_rf = true; break;
        case PC_RULE_SHL:
            res = (uint8_t)(a << 1);
            f = (uint8_t)((f & 8U) | ((a & 8U) >> 2));
            update_rf = true;
            break;
        case PC_RULE_SHR:
            res = (uint8_t)(a >> 1);
            f = (uint8_t)((f & 8U) | ((a & 1U) << 1));
            update_rf = true;
            break;
        case PC_RULE_LDI:
            next.regs = id4_set_reg(next.regs, 0, pm->imm);
            break;
        case PC_RULE_MOV:
            next.regs = id4_set_reg(next.regs, pm->dst, b);
            break;
        case PC_RULE_LD:
            res = id4_get_ram(s, pm->imm);
            update_rf = true;
            break;
        case PC_RULE_ST:
            next.ram = id4_set_ram(next.ram, pm->imm, id4_get_reg(s, 0));
            break;
        case PC_RULE_BRANCH: {
            uint8_t feats[10];
            extract_branch_features(s, instr, *bhist, pm->branch_bias, feats);
            bool taken = gbdt_predict_prob(o, feats) >= 0.5;
            delta = taken ? (int)pm->rel_offset : 1;
            *bhist = (uint8_t)((*bhist << 1) | (taken ? 1U : 0U));
            break;
        }
        case PC_RULE_JMP:
            delta = (int)pm->rel_offset;
            break;
        default:
            break;
    }

    if (update_rf) {
        uint8_t v = (uint8_t)(res & 15U);
        next.regs = id4_set_reg(next.regs, (pm->kind == PC_RULE_LD) ? 0 : pm->dst, v);
        next.flags = (uint8_t)((f & 10U) | (v == 0U ? 1U : 0U) | ((v & 8U) >> 1));
    }
    next.pc = (uint8_t)((s.pc + delta) & 255);
    return next;
}

void oracle_predict_batch(TimeSkipOracle *o, const Id4Rom *rom, Id4State *pred, uint32_t k) {
    if (!o || !rom || !pred || k == 0) return;
    uint8_t bh = o->branch_hist;
    for (uint32_t i = 0; i < k; i++) {
        pred[i + 1] = oracle_predict_one(o, rom, pred[i], &bh);
    }
    o->proposals_spec++;
}

void oracle_learn_transition(TimeSkipOracle *o, const Id4Rom *rom, Id4State before, Id4State after) {
    if (!o || !rom) return;
    uint8_t instr = rom->bytes[before.pc];
    uint8_t op = (uint8_t)(instr >> 4);
    uint8_t x = (uint8_t)(instr & 0xFU);
    PcModel *pm = &o->pc_models[before.pc];

    pm->dst = (uint8_t)(x >> 2);
    pm->src = (uint8_t)(x & 3U);
    pm->imm = x;
    pm->rel_offset = (int8_t)((x < 8U) ? (int)x : (int)x - 16);

    static const uint8_t op_to_rule[16] = {
        PC_RULE_NOP, PC_RULE_ADD, PC_RULE_SUB, PC_RULE_AND,
        PC_RULE_OR,  PC_RULE_XOR, PC_RULE_NOT, PC_RULE_SHL,
        PC_RULE_SHR, PC_RULE_LDI, PC_RULE_MOV, PC_RULE_LD,
        PC_RULE_ST,  PC_RULE_BRANCH, PC_RULE_BRANCH, PC_RULE_JMP
    };
    pm->kind = op_to_rule[op];

    if (op == 13U || op == 14U) {
        int taken = (after.pc != (uint8_t)((before.pc + 1) & 255)) ? 1 : 0;
        uint8_t feats[10];
        extract_branch_features(before, instr, o->branch_hist, pm->branch_bias, feats);
        gbdt_update_online(o, feats, taken);
        if (taken && pm->branch_bias < 4) pm->branch_bias++;
        else if (!taken && pm->branch_bias > -4) pm->branch_bias--;
        o->branch_hist = (uint8_t)((o->branch_hist << 1) | (uint8_t)taken);
    }

    pm->seen = 1;
    o->online_updates++;
}
