#include "events.c"

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "failure at line %d, seed=%" PRIu64 ", cap=%u, %s\n", __LINE__, seed, cap, #x); exit(1); } } while (0)

static uint64_t seed = UINT64_C(8458199412);
static unsigned cap;
static uint64_t nodes, calls, signals, certified_calls, actions, plans, short_plans, reference_steps;

static uint64_t sample(void) {
    return id4_mix64(++seed);
}

static uint64_t draw(uint64_t k) {
    return sample() % k;
}

static void inspect(const Id4Events *p) {
    CHECK(p->info.levels <= 64 && p->info.nodes <= cap && p->info.head < 256);
    if (!p->info.levels) {
        CHECK(!p->nodes && !p->info.nodes);
        return;
    }
    ++plans;
    if (p->info.levels < 10) ++short_plans;
    unsigned n = p->info.nodes;
    CHECK(n >= 2 && p->nodes && p->nodes[0].bit == STATE_BITS && p->nodes[1].bit == STATE_BITS);
    bool *reachable = calloc(n, sizeof *reachable);
    CHECK(reachable);
    for (unsigned l = 0; l < p->info.levels; ++l) {
        const Summary *s = &p->levels[l];
        CHECK(s->veto < n && s->veto != 1);
        reachable[s->veto] = true;
        for (unsigned i = 0; i < 64; ++i) {
            CHECK(s->price[i] < n);
            reachable[s->price[i]] = true;
            CHECK(((s->fixed >> i) & 1) == (s->price[i] == 1));
            CHECK(((s->variable >> i) & 1) == (s->price[i] > 1));
        }
        CHECK(!(s->meta >> (STATE_BITS - REG_BASE)));
        for (unsigned i = 0; i < STATE_BITS; ++i) {
            CHECK(s->state[i] < n);
            reachable[s->state[i]] = true;
            Node root = p->nodes[s->state[i]];
            bool retained = root.bit == i && root.lo == 0 && root.hi == 1;
            bool changed = i < REG_BASE ? ((s->ram >> i) & 1) : ((s->meta >> (i - REG_BASE)) & 1);
            CHECK(changed != retained);
        }
    }
    for (unsigned i = n; i > 2; ) {
        Node v = p->nodes[--i];
        CHECK(reachable[i] && v.bit < STATE_BITS && v.lo != v.hi && v.lo < i && v.hi < i);
        CHECK(p->nodes[v.lo].bit > v.bit && p->nodes[v.hi].bit > v.bit);
        reachable[v.lo] = true;
        reachable[v.hi] = true;
        ++nodes;
    }
    free(reachable);
}

static Id4State random_start(uint8_t pc) {
    Id4State s = {.pc = pc};
    s.ram = sample();
    s.regs = sample();
    s.flags = draw(16);
    return s;
}

static void check(const Id4Events *p, const Id4Rom *r, const Id4Watch *watch, unsigned count, Id4State s) {
    ++calls;
    unsigned budget = draw(3000);
    uint64_t allowance = draw(4) ? UINT64_MAX : draw(16);
    Id4Run got = id4_until_bounded(p, s, budget, allowance);
    CHECK(got.elapsed <= budget && got.scalar <= got.elapsed && got.elapsed - got.scalar == got.certified);
    CHECK(got.blocks <= got.certified && got.blocks + got.scalar <= allowance);
    CHECK(!!got.blocks == !!got.certified);
    CHECK(got.hits || got.elapsed == budget || got.scalar + got.blocks == allowance);
    uint64_t hits = 0;
    for (unsigned j = 0; j < got.elapsed; ++j) {
        CHECK(!hits);
        uint8_t op = r->bytes[s.pc];
        s = id4_step(s, op);
        for (unsigned k = 0; k < count; ++k) {
            Id4Watch w = watch[k];
            if ((op & w.op_mask) != (w.op_value & w.op_mask)) continue;
            if ((s.ram & w.mask.ram) != (w.value.ram & w.mask.ram)) continue;
            if ((s.regs & w.mask.regs) != (w.value.regs & w.mask.regs)) continue;
            if ((s.flags & w.mask.flags) != (w.value.flags & w.mask.flags)) continue;
            if ((s.pc & w.mask.pc) != (w.value.pc & w.mask.pc)) continue;
            hits |= UINT64_C(1) << k;
        }
    }
    CHECK(got.hits == hits && id4_state_eq(s, got.state));
    signals += hits != 0;
    certified_calls += got.certified != 0;
    reference_steps += got.elapsed;
    actions += got.blocks + got.scalar;
}

static void generate_watch(Id4Watch *w, const Id4Rom *r, unsigned last) {
    w->value = random_start(draw(last + 2));
    switch (draw(6)) {
        case 0: w->mask.pc = 255; break;
        case 1: w->mask.ram = UINT64_C(15) << (4 * draw(16)); break;
        case 2: w->mask.regs = draw(256); break;
        case 3: w->mask.flags = draw(16); break;
        case 4:
            w->mask.flags = 15;
            w->mask.regs = draw(256);
            break;
        case 5:
            w->mask.regs = sample();
            w->mask.flags = sample() & 15;
            w->mask.pc = sample();
            break;
    }
    if (draw(2)) {
        w->op_mask = draw(2) ? 0xff : 0xf0;
        w->op_value = r->bytes[draw(last + 1)];
    }
}

int main(void) {
    for (unsigned i = 0; i < 1400; ++i) {
        uint8_t image[11] = {0x91, 0xac};
        unsigned span = 1 + draw(8);
        unsigned offset = draw(2) * 2;
        for (unsigned j = 0; j < span; ++j) {
            uint8_t op = draw(5) ? draw(208) : 0xd1 + draw(2);
            if (!draw(8)) {
                op = draw(2) ? 0xd0 : 0xe0;
                op += draw(16);
            }
            image[j + offset] = op;
        }
        image[offset + span] = 0x100 - span;
        Id4Rom r;
        id4_rom_init(&r, image, offset + span + 1);
        Id4Watch watch[4] = {0};
        unsigned count = draw(5);
        for (unsigned j = 0; j < count; ++j) generate_watch(&watch[j], &r, offset + span);
        cap = draw(4) ? 80 + draw(1300) : 1537 + draw(14000);
        Id4Events *p = id4_events_new(&r, watch, count, cap);
        CHECK(p);
        inspect(p);
        for (unsigned j = 0; j < 48; ++j) {
            Id4State s = random_start(draw(10) ? p->info.head : draw(256));
            if (draw(6)) s.regs = (s.regs & ~p->guard) | p->expected;
            check(p, &r, watch, count, s);
        }
        id4_events_free(p);
    }
    CHECK(plans && short_plans && nodes && signals && certified_calls && certified_calls < calls);
    printf("compiled=%" PRIu64 " short=%" PRIu64 " nodes=%" PRIu64 " total=%" PRIu64
           " hits=%" PRIu64 " certified=%" PRIu64 " scalar_steps=%" PRIu64 " actions=%" PRIu64 "\n",
           plans, short_plans, nodes, calls, signals, certified_calls, reference_steps, actions);
    return 0;
}
