#ifndef HYPER_ID4_ORACLE_H
#define HYPER_ID4_ORACLE_H

#include <stdbool.h>
#include <stdint.h>
#include "../include/id4_state.h"

#define ORACLE_VISIT_CAP 32768
#define ORACLE_GBDT_TREES 24

typedef struct {
    Id4State state;
    uint64_t cycle;
    uint8_t occupied;
} VisitEntry;


typedef enum {
    PC_RULE_NONE = 0,
    PC_RULE_NOP,
    PC_RULE_ADD,
    PC_RULE_SUB,
    PC_RULE_AND,
    PC_RULE_OR,
    PC_RULE_XOR,
    PC_RULE_NOT,
    PC_RULE_SHL,
    PC_RULE_SHR,
    PC_RULE_LDI,
    PC_RULE_MOV,
    PC_RULE_LD,
    PC_RULE_ST,
    PC_RULE_BRANCH,
    PC_RULE_JMP
} PcRuleKind;

typedef struct {
    uint8_t seen;
    uint8_t kind;
    uint8_t dst;
    uint8_t src;
    uint8_t imm;
    int8_t rel_offset;
    int8_t branch_bias;
} PcModel;


typedef struct {
    uint8_t feat_idx;
    uint8_t threshold;
    double left_weight;
    double right_weight;
} GbdtStump;


typedef struct {
    uint8_t valid;
    uint8_t loop_pc;
    uint64_t last_cycle;
    Id4State last_state;
} BackEdgeTrack;

typedef struct {
    VisitEntry *visits;
    size_t visit_cap;
    PcModel pc_models[256];
    GbdtStump branch_gbdt[ORACLE_GBDT_TREES];
    BackEdgeTrack back_edges[256];
    uint8_t branch_hist;
    double gbdt_lr;
    uint64_t proposals_cycle;
    uint64_t proposals_affine;
    uint64_t proposals_spec;
    uint64_t online_updates;
} TimeSkipOracle;

bool oracle_init(TimeSkipOracle *o);
void oracle_free(TimeSkipOracle *o);
void oracle_reset_run(TimeSkipOracle *o);


bool oracle_observe_and_check_cycle(TimeSkipOracle *o, Id4State s, uint64_t cycle, uint64_t *out_period);


bool oracle_check_affine_loop(TimeSkipOracle *o, Id4State s, uint64_t cycle,
                              uint64_t *out_loop_len, uint8_t *out_reg_idx, uint8_t *out_delta);


void oracle_predict_batch(TimeSkipOracle *o, const Id4Rom *rom, Id4State *pred, uint32_t k);


void oracle_learn_transition(TimeSkipOracle *o, const Id4Rom *rom, Id4State before, Id4State after);

#endif
