#include "group.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#define CHECK(expr) do { if (!(expr)) { fprintf(stderr, "group failure at line %d: %s\n", __LINE__, #expr); exit(1); } } while (0)

enum { LANES = 5 };
static unsigned checks, ties, replays;
static uint64_t committed, dropped;

typedef uint64_t (*Observer)(Id4State, uint8_t);

static uint64_t at_zero(Id4State s, uint8_t op) {
    return s.pc == 0 ? (op == 0 ? 3 : 1) : 0;
}

static uint64_t posted(Id4State s, uint8_t op) {
    return op == 0xcf ? (id4_get_ram(s, 15) == 1 ? 3 : 1) : 0;
}

static Id4Group check_run(Id4Actor *a, size_t n, const Id4Rom *rom, Observer observe,
                          const Id4Events *silent, uint64_t limit, uint64_t window) {
    Id4State ref[LANES];
    uint64_t hits[LANES] = {0};
    CHECK(n <= LANES);
    for (size_t i = 0; i < n; ++i) ref[i] = a[i].state;
    uint64_t t = 0;
    size_t count = 0;
    while (t < limit && !count) {
        ++t;
        for (size_t i = 0; i < n; ++i) {
            uint8_t op = rom->bytes[ref[i].pc];
            ref[i] = id4_step(ref[i], op);
            if (a[i].plan != silent) hits[i] = observe(ref[i], op);
            count += hits[i] != 0;
        }
    }
    Id4Group g;
    CHECK(id4_group_until(a, n, limit, window, &g));
    CHECK(g.elapsed == t && g.hit_actors == count);
    CHECK(g.windows == (t ? 1 + (t - 1) / window : 0));
    uint64_t start = t ? (t - 1) / window * window : 0;
    uint64_t end = limit - start > window ? start + window : limit;
    for (size_t i = 0; i < n; ++i) {
        CHECK(id4_state_eq(ref[i], a[i].state));
        CHECK(a[i].hits == hits[i]);
        CHECK(a[i].scalar <= t && a[i].certified == t - a[i].scalar);
        uint64_t trial = t;
        if (!hits[i]) {
            while (trial < end) {
                uint8_t op = rom->bytes[ref[i].pc];
                ref[i] = id4_step(ref[i], op);
                ++trial;
                if (a[i].plan != silent && observe(ref[i], op)) break;
            }
        }
        end = trial;
        CHECK(a[i].overrun == trial - t);
        uint64_t discard = trial > t ? trial - start : 0;
        CHECK(a[i].discarded_scalar <= discard && a[i].discarded_certified == discard - a[i].discarded_scalar);
        replays += discard != 0;
        dropped += discard;
        committed += t;
    }
    ++checks;
    ties += count > 1;
    return g;
}

static void boundaries(void) {
    Id4Rom rom;
    id4_rom_init(&rom, NULL, 0);
    const Id4Watch watch[] = {
        {.mask.pc = 255},
        {.mask.pc = 255, .op_mask = 255}
    };
    Id4Events *signal = id4_events_new(&rom, watch, 2, 0);
    Id4Events *quiet = id4_events_new(&rom, NULL, 0, 0);
    CHECK(signal && quiet);
    Id4Actor a[LANES] = {{.plan = signal, .state.pc = 221, .hits = 19}};
    Id4Group g = {.elapsed = 23};
    CHECK(!id4_group_until(NULL, 1, 200, 50, &g));
    CHECK(!id4_group_until(a, 0, 200, 50, &g));
    CHECK(!id4_group_until(a, 1, 200, 0, &g));
    CHECK(!id4_group_until(a, 1, 200, 50, NULL));
    CHECK(!id4_group_until(a, SIZE_MAX, 200, 50, &g));
    CHECK(!id4_group_until(a, 2, 200, 50, &g));
    a[1] = (Id4Actor){.plan = signal, .state.flags = 16};
    CHECK(!id4_group_until(a, 2, 200, 50, &g));
    CHECK(a[0].hits == 19 && a[0].state.pc == 221 && g.elapsed == 23);
    const uint8_t pc[] = {221, 237, 253, 253, 255};
    const uint64_t windows[] = {1, 2, 3, 5, 64, UINT64_MAX};
    for (size_t k = 0; k < sizeof windows / sizeof *windows; ++k) {
        for (unsigned rotation = 0; rotation < LANES; ++rotation) {
            for (unsigned limit = 0; limit <= 65; ++limit) {
                for (unsigned i = 0; i < LANES; ++i) {
                    unsigned j = (i + rotation) % LANES;
                    a[i] = (Id4Actor){.plan = j == 4 ? quiet : signal,
                        .state = {123 + j, 7, pc[j], 15}, .hits = UINT64_MAX, .overrun = 55};
                }
                g = check_run(a, LANES, &rom, at_zero, quiet, limit, windows[k]);
                CHECK(g.hit_actors == (limit >= 3 ? 2U : 0U));
            }
        }
        a[0] = (Id4Actor){.plan = quiet};
        check_run(a, 1, &rom, at_zero, quiet, 1025, windows[k]);
        a[0] = (Id4Actor){.plan = signal, .state.pc = 0};
        check_run(a, 1, &rom, at_zero, quiet, 256, windows[k]);
    }
    a[0] = (Id4Actor){.plan = quiet};
    a[1] = (Id4Actor){.plan = signal, .state.pc = 253};
    check_run(a, 2, &rom, at_zero, quiet, UINT64_MAX, 64);
    CHECK(a[0].overrun == 61 && a[0].state.pc == 3 && !a[0].hits);
    id4_events_free(quiet);
    id4_events_free(signal);
}

static void distant(void) {
    enum { LAST = 11 };
    uint8_t bytes[2 + 5 * LAST + 4] = {0x91, 0xac};
    unsigned at = 2;
    for (unsigned d = 0; d <= LAST; ++d) {
        bytes[at++] = 0xb0 + d;
        bytes[at++] = 0x13;
        bytes[at++] = 0xc0 + d;
        if (d < LAST) bytes[at++] = 0xe2;
        bytes[at++] = d == 0 || d == LAST ? 0xfc : 0xfb;
    }
    CHECK(at == sizeof bytes);
    Id4Rom rom;
    id4_rom_init(&rom, bytes, at);
    Id4Watch watch = {.op_mask = 255, .op_value = 0xc0 + LAST};
    Id4Events *counter = id4_events_new(&rom, &watch, 1, 0);
    id4_rom_init(&rom, NULL, 0);
    Id4Events *quiet = id4_events_new(&rom, NULL, 0, 0);
    CHECK(counter && quiet);
    CHECK(id4_events_info(quiet).levels >= 56 && id4_events_info(counter).levels >= 44);
    uint64_t high = UINT64_C(1) << (4 * LAST);
    uint64_t event = 2 + 4 * LAST + 3;
    for (uint64_t n = high - 1; n; n /= 16) event += 5 * n;
    uint64_t canary = UINT64_C(0x7654) << 48;
    const uint64_t budgets[] = {event - 1, event, event + 1, UINT64_MAX};
    for (unsigned k = 0; k < 4; ++k) {
        Id4Actor a[] = {
            {.plan = quiet, .state.pc = 221},
            {.plan = counter},
            {.plan = counter, .state.ram = canary}
        };
        Id4Group g;
        uint64_t window = k == 2 ? event - 1 : UINT64_MAX;
        CHECK(id4_group_until(a, 3, budgets[k], window, &g));
        bool hit = budgets[k] >= event;
        uint64_t t = hit ? event : budgets[k];
        CHECK(g.elapsed == t && g.hit_actors == (hit ? 2U : 0U));
        CHECK(g.windows == (k == 2 ? 2U : 1U));
        CHECK(id4_state_eq(a[0].state, (Id4State){.pc = (uint8_t)(221 + t)}));
        CHECK(!a[0].hits && a[0].overrun == budgets[k] - t);
        uint64_t expected = k == 2 ? 2 : budgets[k] > event ? budgets[k] : 0;
        CHECK(a[0].discarded_scalar <= expected && a[0].discarded_certified == expected - a[0].discarded_scalar);
        for (unsigned i = 1; i < 3; ++i) {
            Id4State end = {.pc = at - 2 + hit, .regs = 0x1001, .ram = (hit ? high : 0) | (i == 2 ? canary : 0)};
            CHECK(id4_state_eq(a[i].state, end));
            CHECK(a[i].hits == hit && !a[i].overrun && !a[i].discarded_certified && !a[i].discarded_scalar);
        }
        for (unsigned i = 0; i < 3; ++i)
            CHECK(a[i].certified > 0 && a[i].certified <= t && a[i].scalar == t - a[i].certified);
    }
    printf("distant_calls=4 simultaneous_store_clock=%" PRIu64 "\n", event);
    id4_events_free(quiet);
    id4_events_free(counter);
}

static void ring(bool show, uint64_t window, unsigned stop) {
    const uint8_t bytes[] = {0x91, 0xac, 0xb1, 0x23, 0xd2, 0xfe, 0xb0, 0xdb, 0xcf, 0xf9};
    const Id4Watch watch[] = {
        {.op_mask = 255, .op_value = 0xcf},
        {.op_mask = 255, .op_value = 0xcf,
         .mask.ram = UINT64_C(15) << 60, .value.ram = UINT64_C(1) << 60}
    };
    Id4Rom rom;
    id4_rom_init(&rom, bytes, sizeof bytes);
    Id4Events *plan = id4_events_new(&rom, watch, 2, 0);
    CHECK(plan);
    enum { N = 3 };
    Id4Actor a[N] = {
        {.plan = plan, .state.ram = 0x24},
        {.plan = plan, .state.ram = 0x24},
        {.plan = plan, .state.ram = 0x30}
    };
    unsigned now = 0, stock = 8, transfers = 0;
    uint64_t windows = 0, reject = 0, overrun = 0;
    unsigned old_replays = replays;
    while (now < stop) {
        unsigned next = now < 31 ? 31 : now < 59 ? 59 : stop;
        if (next > stop) next = stop;
        Id4Group g = check_run(a, N, &rom, posted, NULL, next - now, window);
        now += (unsigned)g.elapsed;
        windows += g.windows;
        for (unsigned i = 0; i < N; ++i) {
            reject += a[i].discarded_certified + a[i].discarded_scalar;
            overrun += a[i].overrun;
        }
        int delta[N] = {0};
        char marks[N + 1] = {0};
        for (unsigned i = 0; i < N; ++i) {
            marks[i] = a[i].hits ? (char)('A' + i) : '.';
            if (a[i].hits) {
                CHECK(id4_get_ram(a[i].state, 0) > 0);
                --delta[i];
                ++delta[(i + 1) % N];
                ++transfers;
            }
        }
        if (now == 11 || now == 31) CHECK(a[0].hits && a[1].hits);
        for (unsigned i = 0; i < N; ++i) {
            int items = id4_get_ram(a[i].state, 0) + delta[i];
            CHECK(items >= 0 && items <= 15);
            a[i].state.ram = id4_set_ram(a[i].state.ram, 0, (uint8_t)items);
        }
        if (now == 31) {
            a[0].state.ram = id4_set_ram(a[0].state.ram, 0, id4_get_ram(a[0].state, 0) + 2);
            a[2].state.ram = id4_set_ram(a[2].state.ram, 1, 1);
            stock += 2;
        }
        if (now == 59) a[1].state.ram = id4_set_ram(a[1].state.ram, 1, 4);
        unsigned total = 0;
        for (unsigned i = 0; i < N; ++i) total += id4_get_ram(a[i].state, 0);
        CHECK(total == stock);
        if (show) printf("clock=%u senders=%s inventory=%u,%u,%u%s\n", now, marks,
                         id4_get_ram(a[0].state, 0), id4_get_ram(a[1].state, 0),
                         id4_get_ram(a[2].state, 0),
                         now == 31 ? " delivered=2 period_C=1" : now == 59 ? " period_B=4" : "");
    }
    if (!show) printf("window=%" PRIu64 " windows=%" PRIu64 " transfers=%u committed=%u replays=%u"
                      " discarded=%" PRIu64 " overrun=%" PRIu64 "\n",
                      window, windows, transfers, now * N, replays - old_replays, reject, overrun);
    if (show) printf("transfers=%u inventory=%u\n", transfers, stock);
    id4_events_free(plan);
}

int main(int argc, char **argv) {
    if (argc == 2 && !strcmp(argv[1], "--demo")) {
        ring(true, 32, 100);
        return 0;
    }
    CHECK(argc == 1);
    boundaries();
    distant();
    ring(false, 1, 10003);
    ring(false, 19, 10003);
    ring(false, UINT64_MAX, 10003);
    CHECK(ties && replays);
    printf("calls=%u simultaneous=%u replays=%u committed=%" PRIu64 " discarded=%" PRIu64 "\n",
           checks, ties, replays, committed, dropped);
    return 0;
}
