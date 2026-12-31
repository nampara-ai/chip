#ifndef HYPER_ID4_STATE_H
#define HYPER_ID4_STATE_H

#include <stdbool.h>
#include <stdint.h>
#include <string.h>

typedef struct {
    uint64_t ram;
    uint16_t regs;
    uint8_t pc;
    uint8_t flags;
} Id4State;

typedef struct {
    uint8_t bytes[256];
    uint16_t length;
    uint64_t hash;
} Id4Rom;

static inline uint64_t id4_mix64(uint64_t x) {
    x ^= x >> 30;
    x *= 0xbf58476d1ce4e5b9ULL;
    x ^= x >> 27;
    x *= 0x94d049bb133111ebULL;
    x ^= x >> 31;
    return x;
}

static inline uint64_t id4_state_hash(Id4State s) {
    uint64_t h1 = id4_mix64(s.ram ^ 0x9e3779b97f4a7c15ULL);
    uint64_t meta = ((uint64_t)s.regs) | ((uint64_t)s.pc << 16) | ((uint64_t)s.flags << 24);
    return id4_mix64(h1 ^ id4_mix64(meta));
}

static inline bool id4_state_eq(Id4State a, Id4State b) {
    return a.ram == b.ram && a.regs == b.regs && a.pc == b.pc && a.flags == b.flags;
}

static inline Id4State id4_state_zero(void) {
    Id4State s = {0, 0, 0, 0};
    return s;
}

static inline void id4_rom_init(Id4Rom *rom, const uint8_t *data, size_t len) {
    memset(rom->bytes, 0, sizeof(rom->bytes));
    if (len > 256) len = 256;
    if (data && len > 0) memcpy(rom->bytes, data, len);
    rom->length = (uint16_t)len;
    uint64_t h = 0xcbf29ce484222325ULL;
    for (int i = 0; i < 256; i++) {
        h ^= rom->bytes[i];
        h *= 0x100000001b3ULL;
    }
    rom->hash = id4_mix64(h);
}

static inline uint8_t id4_get_reg(Id4State s, int idx) {
    return (uint8_t)((s.regs >> (4 * idx)) & 0xFU);
}

static inline uint16_t id4_set_reg(uint16_t regs, int idx, uint8_t val) {
    uint16_t mask = (uint16_t)(0xFU << (4 * idx));
    return (uint16_t)((regs & ~mask) | ((uint16_t)(val & 0xFU) << (4 * idx)));
}

static inline uint8_t id4_get_ram(Id4State s, int addr) {
    return (uint8_t)((s.ram >> (4 * addr)) & 0xFULL);
}

static inline uint64_t id4_set_ram(uint64_t ram, int addr, uint8_t val) {
    uint64_t mask = 0xFULL << (4 * addr);
    return (ram & ~mask) | ((uint64_t)(val & 0xFU) << (4 * addr));
}

static inline Id4State id4_step(Id4State s, uint8_t instr) {
    uint8_t op = (uint8_t)(instr >> 4);
    uint8_t x = (uint8_t)(instr & 0xFU);
    int d = (int)(x >> 2);
    int src = (int)(x & 3U);

    uint8_t a = id4_get_reg(s, d);
    uint8_t b = id4_get_reg(s, src);
    int delta = 1;
    uint8_t f = s.flags;
    uint8_t result = 0;
    bool write_reg_flags = false;

    switch (op) {
        case 0:
            break;
        case 1: {
            uint8_t res = (uint8_t)(a + b);
            uint8_t ov = (uint8_t)((~(a ^ b) & (a ^ res)) & 8U);
            f = (uint8_t)((res >= 16U ? 2U : 0U) | ov);
            result = res;
            write_reg_flags = true;
            break;
        }
        case 2: {
            uint8_t rhs = (uint8_t)(b ^ 15U);
            uint8_t res = (uint8_t)(a + rhs + 1U);
            uint8_t ov = (uint8_t)((~(a ^ rhs) & (a ^ res)) & 8U);
            f = (uint8_t)((res >= 16U ? 2U : 0U) | ov);
            result = res;
            write_reg_flags = true;
            break;
        }
        case 3:
            result = (uint8_t)(a & b);
            write_reg_flags = true;
            break;
        case 4:
            result = (uint8_t)(a | b);
            write_reg_flags = true;
            break;
        case 5:
            result = (uint8_t)(a ^ b);
            write_reg_flags = true;
            break;
        case 6:
            result = (uint8_t)(15U ^ a);
            write_reg_flags = true;
            break;
        case 7:
            result = (uint8_t)(a << 1);
            f = (uint8_t)((f & 8U) | ((a & 8U) >> 2));
            write_reg_flags = true;
            break;
        case 8:
            result = (uint8_t)(a >> 1);
            f = (uint8_t)((f & 8U) | ((a & 1U) << 1));
            write_reg_flags = true;
            break;
        case 9:
            s.regs = id4_set_reg(s.regs, 0, x);
            break;
        case 10:
            s.regs = id4_set_reg(s.regs, d, b);
            break;
        case 11:
            d = 0;
            result = id4_get_ram(s, x);
            write_reg_flags = true;
            break;
        case 12:
            s.ram = id4_set_ram(s.ram, x, id4_get_reg(s, 0));
            break;
        case 13:
            if (f & 1U) delta = (x < 8U) ? (int)x : (int)x - 16;
            break;
        case 14:
            if (f & 2U) delta = (x < 8U) ? (int)x : (int)x - 16;
            break;
        case 15:
            delta = (x < 8U) ? (int)x : (int)x - 16;
            break;
    }

    if (write_reg_flags) {
        uint8_t v = (uint8_t)(result & 15U);
        s.regs = id4_set_reg(s.regs, d, v);
        s.flags = (uint8_t)((f & 10U) | (v == 0U ? 1U : 0U) | ((v & 8U) >> 1));
    }
    s.pc = (uint8_t)((s.pc + delta) & 255);
    return s;
}

static inline Id4State id4_step_rom(Id4State s, const Id4Rom *rom) {
    return id4_step(s, rom->bytes[s.pc]);
}

#endif
