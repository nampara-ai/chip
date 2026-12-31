#include "layer4/jit_compiler.c"

static Flow flow;
static Wiring output;
static Id4Rom image;
static unsigned origin, serial, successes, refusals, guarded, long_paths, variable;
static uint64_t seed = UINT64_C(0x1d4c0597ae);
static uint64_t tests, steps, native_checks, terms_up, terms_down;
static const char *label;

static uint64_t random_word(void) {
    seed += UINT64_C(0x9e3779b97f4a7c15);
    return id4_mix64(seed);
}

static void fail(const char *why) {
    fprintf(stderr, "FAIL %s case=%u %s pc=%u bound=%u\n", why, serial, label,
            origin, flow.region.entry.length);
    for (unsigned i = 0; i < 256; ++i) fprintf(stderr, "%02x", image.bytes[i]);
    fputc('\n', stderr);
    exit(EXIT_FAILURE);
}

static void dump(const char *role, Id4State s, int cycles) {
    fprintf(stderr, "%s pc=%u regs=%04x flags=%x ram=%016" PRIx64 " cycles=%d\n",
            role, s.pc, s.regs, s.flags, s.ram, cycles);
}

static Id4State sample(unsigned n, bool apply_guard) {
    Id4State s = id4_state_zero();
    s.pc = (uint8_t)origin;
    s.flags = n & 15;
    s.ram = random_word();
    s.regs = (uint16_t)random_word();
    s.regs = (uint16_t)((s.regs & 0xff00) | ((n >> 4) & 255));
    if (n < 16) s.ram = UINT64_C(0x1111111111111111) * n;
    if (apply_guard)
        for (int r = 0; r < 4; ++r)
            if (flow.region.entry.guard[r] >= 0)
                s.regs = id4_set_reg(s.regs, r, (uint8_t)flow.region.entry.guard[r]);
    return s;
}

static void validate_graph(void) {
    const Logic *l = &flow.logic;
    if (l->overflow || l->next > MAX_GATES || l->next < FIRST_GATE) fail("gate count");
    if (flow.region.entry.length < 3 || flow.region.entry.length > 256) fail("bound");
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        Gate op = l->g[i];
        if (op.a >= i || op.b >= i) fail("forward gate reference");
        if (op.op != '&' && op.op != '|' && op.op != '^') fail("unknown gate");
    }
    for (unsigned i = 0; i < STATE_BITS; ++i)
        if (output.bit[i] >= l->next) fail("output reference");
    for (unsigned i = l->next; i < MAX_GATES; ++i)
        if (flow.weight[i]) fail("nonexistent cost term");
    for (unsigned i = 2; i < l->next; ++i) {
        terms_up += flow.weight[i] > 0;
        terms_down += flow.weight[i] < 0;
    }
}

static Id4State evaluate(Id4State in, int *cost) {
    uint8_t value[MAX_GATES];
    value[0] = 0;
    value[1] = 1;
    for (unsigned i = 0; i < 64; ++i) value[INPUT_BASE + i] = (in.ram >> i) & 1;
    for (unsigned i = 0; i < 16; ++i) value[INPUT_BASE + 64 + i] = (in.regs >> i) & 1;
    for (unsigned i = 0; i < 4; ++i) value[INPUT_BASE + 80 + i] = (in.flags >> i) & 1;
    for (unsigned i = FIRST_GATE; i < flow.logic.next; ++i) {
        Gate op = flow.logic.g[i];
        unsigned a = value[op.a], b = value[op.b];
        value[i] = op.op == '&' ? a & b : op.op == '|' ? a | b : a ^ b;
    }
    *cost = flow.weight[1];
    for (unsigned i = 2; i < flow.logic.next; ++i)
        *cost += flow.weight[i] * value[i];
    Id4State out = id4_state_zero();
    out.pc = in.pc;
    for (unsigned i = 0; i < 64; ++i) out.ram |= (uint64_t)value[output.bit[i]] << i;
    for (unsigned i = 0; i < 16; ++i) out.regs |= value[output.bit[64+i]] << i;
    for (unsigned i = 0; i < 4; ++i) out.flags |= value[output.bit[80+i]] << i;
    return out;
}

static unsigned compare_round(Id4State start) {
    unsigned cycles = 0;
    Id4State ref = start;
    do {
        ref = id4_step_rom(ref, &image);
        ++cycles;
    } while (ref.pc != start.pc && cycles < 256);
    steps += cycles;
    ++tests;
    int debit;
    Id4State got = evaluate(start, &debit);
    if (ref.pc != start.pc || cycles > flow.region.entry.length ||
        (int)cycles != debit || !id4_state_eq(got, ref)) {
        dump("start", start, 0);
        dump("scalar", ref, (int)cycles);
        dump("gates", got, debit);
        fail("return state, debit or bound");
    }
    for (int reg = 0; reg < 4; ++reg)
        if (flow.region.entry.guard[reg] >= 0 &&
            id4_get_reg(ref, reg) != flow.region.entry.guard[reg]) fail("guard invalidated");
    return cycles;
}

static void check_native(bool accepted) {
    Id4JitModule module = {0};
    if (!jit_compile_rom(&module, &image) || !module.fn) fail("native compile");
    unsigned length = accepted ? flow.region.entry.length : 32;
    unsigned stops[] = {0, 1, 31, 32, 33, length-1, length, length+1,
                        2*length-1, 2*length, 2*length+1, 1025};
    for (unsigned i = 0; i < 128; ++i) {
        Id4State s = sample(i * 31, accepted);
        if (accepted && (i & 1))
            for (int r = 0; r < 4; ++r)
                if (flow.region.entry.guard[r] >= 0) {
                    s.regs ^= (uint16_t)(1U << (4*r));
                    break;
                }
        for (unsigned k = 0; k < sizeof stops / sizeof *stops; ++k) {
            unsigned total = stops[k];
            Id4State ref = s, got = s;
            for (unsigned t = 0; t < total; ++t) ref = id4_step_rom(ref, &image);
            module.fn(&got, total);
            ++native_checks;
            if (!id4_state_eq(got, ref)) {
                dump("start", s, 0);
                dump("scalar", ref, (int)total);
                dump("native", got, (int)total);
                fail("native fallback or guard");
            }
        }
    }
    jit_free(&module);
}

static bool attempt(const char *name, const uint8_t *code, unsigned len, unsigned pc,
                    bool prefix, int expected, unsigned samples) {
    label = name;
    ++serial;
    origin = pc;
    uint8_t data[256] = {0};
    if (!len || len > 256 || pc > 255) fail("bad fixture");
    if (prefix) {
        if (pc < 4 || pc + len > 256) fail("bad prefix");
        memcpy(data, (const uint8_t[]){0x9a,0xac,0x93,0xa8}, 4);
    }
    for (unsigned i = 0; i < len; ++i) data[(i+pc)&255] = code[i];
    id4_rom_init(&image, data, 256);
    bool ok = compile_flow(&flow, &image, pc, &output);
    if (expected == 1 && !ok) fail("unexpected rejection");
    if (expected == 0 && ok) fail("unexpected acceptance");
    if (!ok) {
        ++refusals;
        if (expected == 0) check_native(false);
        return false;
    }
    ++successes;
    validate_graph();
    for (unsigned r = 0; r < 4; ++r)
        if (flow.region.entry.guard[r] >= 0) {
            ++guarded;
            break;
        }
    unsigned low = 257, high = 0;
    for (unsigned j = 0; j < samples; ++j) {
        unsigned idx = samples >= 4096 ? j : (unsigned)((random_word() & 4080) | (j & 15));
        unsigned ticks = compare_round(sample(idx, true));
        if (ticks > high) high = ticks;
        if (ticks < low) low = ticks;
    }
    if (high > low) ++variable;
    if (high > 32) ++long_paths;
    return true;
}

static void directed(void) {
    const uint8_t nested[] = {0xe3,0xcf,0xf4,0xd3,0x21,0xcf,0xbf,0xf9};
    const uint8_t alias[] = {0xbf,0xd4,0xc0,0x11,0xcf,0xe2,0xb0,0xcf,0xf8};
    const uint8_t repeated[] = {0xd3,0x9f,0xc0,0xd2,0xc7,0xe2,0xcf,0xf9};
    const uint8_t fixed[] = {0x90,0x10,0xd3,0x71,0xef,0x51,0xe2,0xcf,0xf8};
    const uint8_t terminal[] = {0xd0,0x11,0xee,0x21,0xd2,0xc0,0xfa};
    const uint8_t crossed[] = {0xe3,0xd4,0x11,0xd4,0x21,0xc0,0xf2,0xbf,0xf8};
    const uint8_t same[] = {0xd1,0xe1,0x10,0xd2,0x47,0xe2,0xcf,0xf9};
    const uint8_t fold[] = {0x90,0x10,0xe2,0xd2,0xc8,0x6a,0x71,0xf9};
    const uint8_t output_guard[] = {0x11,0xe3,0xcf,0xd2,0xc2,0x97,0xfa};
    const uint8_t longer_taken[] = {0xd3,0xf6,0x00,0xe2,0xcf,0xb0,0x70,0xf9};
    const uint8_t scatter[] = {0xb0,0x70,0xe3,0xcf,0xd2,0xc7,0x71,0xf9};
    attempt("nested", nested, sizeof nested, 0, false, 1, 4096);
    attempt("alias", alias, sizeof alias, 252, false, 1, 4096);
    attempt("shared predicate", repeated, sizeof repeated, 127, false, 1, 4096);
    attempt("return edge", terminal, sizeof terminal, 254, false, 1, 4096);
    attempt("overlapping arms", crossed, sizeof crossed, 0, false, 1, 4096);
    attempt("same successor", same, sizeof same, 63, false, 1, 4096);
    attempt("fold", fold, sizeof fold, 93, true, 1, 4096);
    attempt("guard", nested, sizeof nested, 4, true, 1, 4096);
    if (flow.region.entry.guard[2] != 3 || flow.region.entry.guard[3] != 10 ||
        flow.region.entry.guard[0] >= 0) fail("bad constants");
    check_native(true);
    attempt("output-derived guard", output_guard, sizeof output_guard, 0, false, 1, 4096);
    if (flow.region.entry.guard[0] != 7) fail("loop constant");
    check_native(true);
    attempt("longer taken arm", longer_taken, sizeof longer_taken, 0, false, 1, 4096);
    check_native(true);
    attempt("scatter", scatter, sizeof scatter, 250, false, 1, 4096);
    check_native(true);
    attempt("unreachable internal cycle", fixed, sizeof fixed, 0, false, -1, 4096);
    uint8_t full[256] = {0xd2};
    attempt("max length", full, sizeof full, 0, false, 1, 4096);
    if (flow.region.entry.length != 256) fail("256 instruction ceiling");
    check_native(true);
}

static uint8_t data_op(void) {
    static const uint8_t common[] = {0x11,0x21,0x10,0x20,0xb0,0xbf,0xc0,0xcf,
                                     0x70,0x80,0xac,0x90,0x9f,0x55,0x6c,0x1e};
    uint64_t bits = random_word();
    return bits & 1 ? common[(bits >> 4) & 15] : (uint8_t)((bits >> 1) % 208);
}

static void graphs(void) {
    for (unsigned i = 0; i < 768; ++i) {
        uint8_t data[256] = {0};
        unsigned blocks = 1 + i % 31;
        for (unsigned j = 0; j < blocks; ++j) {
            uint8_t *p = data + 8*j;
            p[0] = data_op();
            p[1] = (random_word() & 1) ? 0xd4 : 0xe4;
            p[2] = data_op();
            p[3] = (random_word() & 1) ? 0xf4 : 0xf3;
            p[4] = j ? 0xf8 : 0xfc;
            p[5] = (random_word() & 1) ? 0xd2 : 0xe2;
            p[6] = data_op();
            p[7] = data_op();
            if (i % 3 == 0) {
                p[5] = data_op();
                p[6] = (random_word() & 1) ? 0xd2 : 0xe2;
            } else if (i % 3 == 1) {
                p[2] = (random_word() & 1) ? 0xd5 : 0xe4;
            }
        }
        data[8*blocks] = 0xfc;
        bool prefix = !(i % 7);
        unsigned origin_pc = prefix ? 4 : (uint8_t)random_word();
        attempt("nested chain", data, 8*blocks+1, origin_pc, prefix, blocks < 4 ? 1 : -1, 64);
    }
    for (unsigned i = 0; i < 512; ++i) {
        uint8_t code[256] = {0};
        unsigned size = 4 + (unsigned)(random_word() % 24);
        for (unsigned j = 0; j < size; ++j) {
            unsigned limit = size-j > 7 ? 7 : size-j;
            if (j == 0 || random_word() % 3 == 0) {
                unsigned op = random_word() & 1 ? 0xd0 : 0xe0;
                code[j] = (uint8_t)(op + 1 + random_word() % limit);
            } else code[j] = data_op();
        }
        attempt("forward graph", code, 256, (uint8_t)random_word(), false, -1, 64);
    }
}

static void rejected(void) {
    const uint8_t sink[] = {0xd2,0xf0,0xfe};
    const uint8_t cycle[] = {0x11,0xe0,0xd2,0xcf,0xfc};
    const uint8_t straight[] = {0x11,0xc0,0xfe};
    attempt("sink", sink, sizeof sink, 0, false, 0, 0);
    attempt("inner cycle", cycle, sizeof cycle, 0, false, 0, 0);
    attempt("no predicate", straight, sizeof straight, 0, false, 0, 0);
    uint8_t crowded[256] = {0};
    memset(crowded, 0xd2, 35);
    attempt("depth limit", crowded, sizeof crowded, 0, false, 0, 0);
    memset(crowded, 0, sizeof crowded);
    memset(crowded, 0xd2, 16);
    attempt("expansion limit", crowded, sizeof crowded, 0, false, 0, 0);
    for (unsigned i = 1; i < 256; ++i)
        crowded[i] = (const uint8_t[]){0x11,0x16,0x1b,0x1c}[i%4];
    attempt("gate limit", crowded, sizeof crowded, 0, false, 0, 0);
    if (!flow.logic.overflow) fail("gate overflow was not exercised");
}

int main(void) {
    directed();
    graphs();
    rejected();
    if (!terms_up || !terms_down || !guarded || !variable || !long_paths) fail("missing coverage");
    printf("PASS %u compiled and %u rejected graphs, %u guarded, %u variable, %u with returns over 32\n",
           successes, refusals, guarded, variable, long_paths);
    printf("PASS %" PRIu64 " symbolic states and costs, %" PRIu64 " scalar steps, %" PRIu64
           " positive and %" PRIu64 " negative cost terms, %" PRIu64 " native guard and fallback checks\n",
           tests, steps, terms_up, terms_down, native_checks);
    return 0;
}
