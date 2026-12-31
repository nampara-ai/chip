#define main inherited_checks
#include "../../v3.5/checks.c"
#undef main

typedef struct {
    uint64_t *plain, *dynamic, *regions;
} Execution;

static Execution work[2];
static uint64_t endpoints[2], invocations[2], pieces[2];

static Id4State run_one(unsigned mode, Id4State x, uint64_t n) {
    Id4JitModule *m = modules + mode;
    Execution c = work[mode];
    if (audit) {
        *c.plain = *c.regions = 0;
        if (c.dynamic) *c.dynamic = 0;
    }
    ++invocations[mode];
    m->fn(&x, n);
    uint64_t d = jit_evaluated_cycles(m), r = jit_evaluated_rounds(m);
    uint64_t w = jit_edge_cycles(m), e = jit_edge_rounds(m);
    if ((!mode && d) || d > n || r > d || e > r || w > d || e > w || r-e > d-w ||
        (!!e != !!w) || ((r == e) != (d == w))) fail("price accounting");
    if (audit && (Wide)*c.plain + *c.regions + (c.dynamic ? *c.dynamic : 0) + d != n)
        fail("audited instructions");
    return x;
}

static void compare(unsigned mode, Id4State actual, Id4State expected, uint64_t n, const char *what) {
    if (!same(actual, expected)) {
        fprintf(stderr, "mode=%u stop=%" PRIu64 "\n", mode, n);
        show("actual", actual);
        show("expected", expected);
        fail(what);
    }
}

static void test_stop(Id4State x, uint64_t n, Id4State expected, bool split) {
    for (unsigned i = 0; i < 2; ++i) {
        compare(i, run_one(i, x, n), expected, n, "direct endpoint");
        ++endpoints[i];
        if (split) {
            uint64_t a = random64() % (n+1), b = a + random64() % (n-a+1);
            Id4State middle = run_one(i, run_one(i, x, a), b-a);
            compare(i, run_one(i, middle, n-b), expected, n, "split endpoint");
            ++pieces[i];
        }
    }
}

static void note(const char *key) {
    Id4JitModule *m = modules + 1;
    printf("\"%s\":{\"debit\":%" PRIu64 ",\"rounds\":%" PRIu64 ",\"edge\":%" PRIu64
           ",\"edge_rounds\":%" PRIu64 ",\"index_bytes\":%" PRIu64 ",\"kind\":%" PRIu64 "},",
           key, jit_evaluated_cycles(m), jit_evaluated_rounds(m), jit_edge_cycles(m),
           jit_edge_rounds(m), jit_stream_bytes(m), jit_stream_kind(m));
    fflush(stdout);
}

static uint64_t demand(Id4State *s) {
    unsigned pc, regs, flags;
    uint64_t n;
    if (scanf("%" SCNu64 " %u %u %u %" SCNu64, &n, &pc, &regs, &flags, &s->ram) != 5 ||
        pc > 255 || regs > 65535 || flags > 15) fail("input state");
    s->pc = pc;
    s->regs = regs;
    s->flags = flags;
    return n;
}

int main(int argc, char **argv) {
    if (argc == 1) {
        calibrate();
        printf("%" PRIu64 "\n", calibrated);
        return 0;
    }
    if (argc != 5) fail("arguments");
    label = argv[1];
    const char *hex = argv[2];
    unsigned len = strlen(hex)/2, head = atoi(argv[3]);
    if (!len || len > 256 || len*2 != strlen(hex) || head > 255) fail("image");
    uint8_t bytes[256];
    for (unsigned i = 0; i < len; ++i)
        if (sscanf(hex + 2*i, "%2hhx", bytes+i) != 1) fail("hex byte");
    id4_rom_init(&image, bytes, len);
    audit = atoi(argv[4]) != 0;
    rng ^= image.hash;
    load_modules();
    for (unsigned i = 0; i < 2; ++i) {
        void *dl = modules[i].dl_handle;
        work[i] = (Execution){dlsym(dl, "id4_plain"), dlsym(dl, "id4_dynamic_cycles"),
                              dlsym(dl, "id4_region_cycles")};
        if (!!work[i].plain != audit || !!work[i].regions != audit) fail("instrumentation");
    }
    Id4State first = {0}, zero = {0}, want = {0};
    for (unsigned i = 0; i < 256 && first.pc != head; ++i) first = step(first);
    if (first.pc != head) fail("unreachable loop");
    printf("{\"plans\":{");
    unsigned found = 0;
    for (unsigned i = 0; i < 256; ++i) {
        char key[32];
        snprintf(key, sizeof key, "id4_plan_%u", i);
        const char *p = dlsym(modules[1].dl_handle, key);
        if (p) printf("%s\"%u\":\"%s\"", found++ ? "," : "", i, p);
    }
    printf("},");
    uint64_t n = demand(&want);
    if (n != 1000003 || !same(forward(zero, n), want)) fail("two reference methods");
    test_stop(zero, n, want, false);
    note("first");
    bool hint = jit_expect_queries(modules + 1, UINT64_MAX);
    n = demand(&want);
    if (n != 1000000007) fail("long stop");
    test_stop(zero, n, want, false);
    note("long");
    uint64_t kind = jit_stream_kind(modules + 1);
    bool enabled = kind && jit_evaluated_cycles(modules + 1) > n*99/100;
    if (kind > 3 || (!!kind != !!jit_stream_bytes(modules + 1))) fail("index identity");
    unsigned requests;
    if (scanf("%u", &requests) != 1 || requests > 12) fail("large requests");
    unsigned completed = 0;
    for (unsigned i = 0; i < requests; ++i) {
        n = demand(&want);
        if (enabled) {
            alarm(15);
            compare(1, run_one(1, zero, n), want, n, "distant endpoint");
            alarm(0);
            ++endpoints[1];
            ++completed;
        }
    }
    Id4State prefix = zero;
    for (unsigned i = 0; i <= 4096; ++i) {
        test_stop(zero, i, prefix, i % 13 == 0);
        prefix = step(prefix);
    }
    for (unsigned pc = 0; pc < 256; ++pc) {
        for (unsigned f = 0; f < 16; ++f) {
            Id4State s = {random64(), (uint16_t)random64(), pc, f};
            unsigned t = 9 + random64() % 512;
            test_stop(s, t, forward(s, t), true);
        }
        Id4State edited = first;
        edited.ram ^= random64();
        edited.regs ^= (uint16_t)random64();
        edited.flags = pc & 15;
        unsigned t = 8192 + random64() % 65536;
        test_stop(edited, t, forward(edited, t), true);
    }
    for (unsigned i = 0; i < 16; ++i) {
        Id4State s = first;
        s.ram = i == 0 ? 0 : i == 1 ? UINT64_MAX : random64();
        s.flags = i;
        unsigned t = 1000003 + i;
        test_stop(s, t, forward(s, t), true);
    }
    n = demand(&want);
    if (n != 1000003) fail("repeat stop");
    test_stop(zero, n, want, false);
    note("repeat");
    printf("\"hint\":%s,\"large_requests\":%u,\"large_completed\":%u,"
           "\"reference_steps\":%" PRIu64 ",\"endpoints\":[%" PRIu64 ",%" PRIu64 "],"
           "\"splits\":[%" PRIu64 ",%" PRIu64 "],\"calls\":[%" PRIu64 ",%" PRIu64 "]}\n",
           hint ? "true" : "false", requests, completed, oracle_steps, endpoints[0], endpoints[1],
           pieces[0], pieces[1], invocations[0], invocations[1]);
    release_modules();
    return 0;
}
