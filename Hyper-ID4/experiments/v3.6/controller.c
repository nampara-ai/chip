#include "../../layer4/jit_compiler.c"
#define main id4_v35_checks_main
#include "../v3.5/checks.c"
#undef main

typedef struct {
    const char *name;
    unsigned head, bits, bound, mask;
    uint16_t variable, guarded_regs;
    uint64_t ram;
} Fixture;

static const Fixture programs[] = {
    {"shift8",6,8,17,48,0,0x0ff0,255},
    {"slew",4,12,9,7,0x0fff,0xf000,0},
    {"fork16",5,16,6,15,0xffff,0,0}
};

static Id4JitModule mod;
static volatile uint64_t *round_count, *exact_count, *plain_count;
static uint64_t transfers, projections, short_stops, long_stops, split_stops, rejected, resumed;
static const Fixture *p;
static Id4State reset_head;

static unsigned difference(Id4State a, Id4State b) {
    unsigned mask = (a.flags ^ b.flags) << 20;
    for (unsigned j = 0; j < 4; ++j)
        if (((a.regs ^ b.regs) >> (4*j)) & 15U) mask |= 1U << j;
    for (unsigned j = 0; j < 16; ++j)
        if (((a.ram ^ b.ram) >> (4*j)) & 15U) mask |= 16U << j;
    return mask;
}

static void test_effects(void) {
    for (unsigned op = 0; op < 256; ++op) {
        unsigned reads, writes_mask;
        controller_effect(op,&reads,&writes_mask);
        for (unsigned digits = 0; digits < 256; ++digits) {
            unsigned a = op/4%4, b = op%4;
            unsigned regs = random64() & 65535U;
            regs = (regs & ~(15U << (a*4))) | ((digits%16) << (a*4));
            if (a != b) regs = (regs & ~(15U << (b*4))) | ((digits/16) << (b*4));
            for (unsigned f = 0; f < 16; ++f) {
                Id4State s = {random64(),regs,digits,f}, t = s;
                for (unsigned j = 0; j < 4; ++j)
                    if (!(reads & (1U << j))) t.regs ^= 15U << (4*j);
                for (unsigned j = 0; j < 16; ++j)
                    if (!(reads & (16U << j))) t.ram ^= UINT64_C(15) << (4*j);
                t.flags ^= 15U & ~(reads >> 20);
                Id4State r = ref(s,op), u = ref(t,op);
                if (difference(s,t) & reads) fail("bad perturbation");
                if ((difference(s,r) | difference(t,u)) & ~writes_mask) fail("missing write");
                if (r.pc != u.pc || (difference(r,u) & writes_mask)) fail("missing read");
                ++transfers;
            }
        }
    }
}

static void load_program(const Fixture *fixture, const char *hex) {
    p = fixture;
    label = p->name;
    unsigned n = strlen(hex)/2;
    if (!n || n > 256 || 2*n != strlen(hex)) fail("bad image");
    uint8_t bytes[256];
    for (unsigned i = 0; i < n; ++i)
        if (sscanf(hex+2*i,"%2hhx",bytes+i) != 1) fail("bad byte");
    id4_rom_init(&image,bytes,n);
    reset_head = forward(id4_state_zero(),p->head);
    if (reset_head.pc != p->head) fail("prefix");
    if (!jit_compile_exact(&mod,&image)) fail("compile");
    char symbol[32];
    snprintf(symbol,sizeof symbol,"id4_plan_%u",p->head);
    const char *plan = dlsym(mod.dl_handle,symbol);
    if (!plan || strcmp(plan,"controller") != 0) fail("controller selection");
    round_count = dlsym(mod.dl_handle,"id4_exact_rounds");
    exact_count = dlsym(mod.dl_handle,"id4_exact_cycles");
    plain_count = dlsym(mod.dl_handle,"id4_plain");
    if (!round_count || !exact_count || (getenv("REQUIRE_AUDIT") && !plain_count)) fail("missing instrumentation");
}

static Id4State seed(unsigned x) {
    Id4State s = {random64(),random64(),p->head,random64() & 15};
    s.regs = (s.regs & ~(p->guarded_regs | p->variable)) | (reset_head.regs & p->guarded_regs) | (x & p->variable);
    s.ram = (s.ram & ~p->ram) | (x & p->ram);
    return s;
}

static unsigned one_round(Id4State *s) {
    for (unsigned i = 1; i <= p->bound; ++i) {
        *s = step(*s);
        if (s->pc == p->head) return i;
    }
    fail("traversal bound");
    return 0;
}

static void verify(Id4State start, uint64_t cycles, Id4State want, const Debit *expected) {
    Id4State got = start;
    uint64_t plain = plain_count ? *plain_count : 0;
    mod.fn(&got,cycles);
    uint64_t exact = *exact_count;
    const char *why = NULL;
    if (!same(got,want)) why = "controller state";
    else if (exact > cycles || (expected && exact != expected->cycles)) why = "controller debit";
    else if (expected && *round_count != expected->rounds) why = "controller rounds";
    else if (plain_count && *plain_count-plain != cycles-exact) why = "controller plain";
    if (why) {
        fprintf(stderr,"budget=%" PRIu64 " exact=%" PRIu64 " rounds=%" PRIu64 "\n",cycles,exact,*round_count);
        show("start",start);
        show("expected",want);
        show("actual",got);
        fail(why);
    }
}

static void enumerate(void) {
    Controller c;
    if (!controller_domain(&c,&image,p->head) || c.bits != p->bits || c.mask != p->mask) fail("projection");
    for (unsigned j = 0; j < 4; ++j) {
        int g = (p->guarded_regs & (15U << (4*j))) ? (reset_head.regs >> (4*j)) & 15 : -1;
        if (c.entry.guard[j] != g) fail("guard");
    }
    uint8_t *edges = malloc(3U << p->bits);
    if (!edges || !controller_fill(&c,&image,p->head,edges) || c.entry.length != p->bound) fail("table");
    for (serial = 0; serial < (1U << p->bits); ++serial) {
        Id4State start = seed(serial), end = start;
        unsigned cost = one_round(&end);
        unsigned target = (end.regs & p->variable) | (end.ram & p->ram);
        uint8_t *edge = edges+3*serial;
        if ((unsigned)(edge[0]+256*edge[1]) != target || edge[2] != cost) fail("edge");
        ++projections;
        Debit ledger[128] = {{0}};
        unsigned last = 2*p->bound+40;
        if (last >= 128) fail("ledger");
        Id4State want = start;
        for (unsigned t = 0; t <= last; ++t) {
            if (t) {
                want = step(want);
                ledger[t] = ledger[t-1];
                if (want.pc == p->head) {
                    ledger[t].cycles = t;
                    ++ledger[t].rounds;
                }
            }
            verify(start,t,want,&ledger[t>32 ? t-p->bound : 0]);
            ++short_stops;
        }
    }
    free(edges);
}

enum { LIMIT = 131072, SLOTS = 2*LIMIT };
typedef struct { Id4State s; uint64_t t; } Snapshot;
static Snapshot path[LIMIT+1];
static unsigned visited[SLOTS], stamps[SLOTS], generation, first, last;

static void trace(Id4State s) {
    if (++generation == 0) fail("trace count");
    uint64_t t = 0;
    for (unsigned i = 0; i <= LIMIT; ++i) {
        path[i] = (Snapshot){s,t};
        unsigned slot = id4_state_hash(s) % SLOTS;
        while (stamps[slot] == generation) {
            unsigned j = visited[slot]-1;
            if (same(s,path[j].s)) {
                first = j;
                last = i;
                return;
            }
            slot = (slot+1)%SLOTS;
        }
        stamps[slot] = generation;
        visited[slot] = i+1;
        t += one_round(&s);
    }
    fail("trace limit");
}

static Id4State sample(uint64_t t, Debit *ledger) {
    uint64_t lap = path[last].t-path[first].t;
    uint64_t q = t < path[first].t ? 0 : (t-path[first].t)/lap;
    t -= q*lap;
    unsigned lo = 0, hi = last;
    while (hi-lo > 1) {
        unsigned mid = lo+(hi-lo)/2;
        if (path[mid].t <= t) lo = mid;
        else hi = mid;
    }
    if (ledger) *ledger = (Debit){q*lap+path[lo].t,q*(last-first)+lo};
    return forward(path[lo].s,t-path[lo].t);
}

static void distant(uint64_t n) {
    Debit ledger;
    sample(n>32 ? n-p->bound : 0,&ledger);
    Id4State want = sample(n,NULL);
    verify(path[0].s,n,want,&ledger);
    if (jit_evaluated_cycles(&mod) != ledger.cycles) fail("reported debit");
    ++long_stops;
    if (!n) return;
    if (!same(step(sample(n-1,NULL)),want)) fail("oracle continuity");
    uint64_t cut = random64()%n;
    Id4State mid = sample(cut,NULL);
    verify(path[0].s,cut,mid,NULL);
    verify(mid,n-cut,want,NULL);
    ++split_stops;
}

static void boundary(unsigned k) {
    unsigned span = last-first;
    uint64_t lap = path[last].t-path[first].t;
    uint64_t v = p->bound + (k < first ? path[k].t :
                 path[first+(k-first)%span].t + lap*((k-first)/span));
    distant(v-1);
    distant(v);
    distant(v+1);
}

static void size_limits(void) {
    for (serial = 0; serial < (1U << p->bits); ++serial) {
        trace(seed(serial));
        boundary(1U << p->bits);
        distant(UINT64_MAX);
    }
    for (serial = 0; serial < 128; ++serial) {
        Id4State s = serial ? seed(random64()) : reset_head;
        trace(s);
        for (unsigned i = 0; i < 256; ++i) {
            if (!same(s,sample(i,NULL))) fail("trace calibration");
            s = step(s);
        }
        uint64_t lap = path[last].t-path[first].t;
        uint64_t cursor = UINT64_MAX-(UINT64_MAX-path[first].t)%lap;
        uint64_t cuts[] = {
            UINT64_MAX, random64(), cursor, path[last].t, path[first].t,
            path[last].t+p->bound, path[first].t+p->bound
        };
        for (unsigned i = 0; i < sizeof cuts/sizeof cuts[0]; ++i) {
            distant(cuts[i]);
            if (cuts[i]) distant(cuts[i]-1);
            if (cuts[i] != UINT64_MAX) distant(cuts[i]+1);
        }
        for (unsigned i = 0; i <= p->bits; ++i) boundary(1U << i);
        for (unsigned i = 0; i < 64; ++i) {
            uint64_t v = UINT64_C(1) << i;
            distant(v-1);
            distant(v);
            distant(v+1);
        }
    }
}

static void guards(void) {
    for (unsigned j = 0; j < 4; ++j) {
        if (!(p->guarded_regs & (15U << (4*j)))) continue;
        for (unsigned v = 1; v < 16; ++v) {
            Id4State s = seed(random64());
            s.regs ^= v << (4*j);
            verify(s,4097,forward(s,4097),&(Debit){0,0});
            ++rejected;
        }
    }
    for (unsigned i = 0; i < 256; ++i) {
        Id4State s = seed(random64());
        s.pc = i;
        s.flags = i;
        verify(s,4097+i,forward(s,4097+i),NULL);
        ++resumed;
        s.pc = p->head;
        verify(s,4097,forward(s,4097),NULL);
        ++resumed;
    }
}

int main(int argc, char **argv) {
    if (argc != 4) return 2;
    calibrate();
    test_effects();
    for (unsigned i = 0; i < 3; ++i) {
        load_program(programs+i,argv[i+1]);
        enumerate();
        guards();
        size_limits();
        jit_free(&mod);
    }
    printf("PASS controller ISA=%" PRIu64 " effects=%" PRIu64 " edges=%" PRIu64 " short=%" PRIu64
           " distant=%" PRIu64 " split=%" PRIu64 " guards=%" PRIu64 " resumed=%" PRIu64 "\n",
           calibrated,transfers,projections,short_stops,long_stops,split_stops,rejected,resumed);
    return 0;
}
