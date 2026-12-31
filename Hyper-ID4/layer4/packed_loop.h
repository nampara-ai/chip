#ifndef ID4_PACKED_LOOP_H
#define ID4_PACKED_LOOP_H

enum { RAM_BITS = 64, REG_BASE = 64, FLAG_BASE = 80, STATE_BITS = 84,
       INPUT_BASE = 2, FIRST_GATE = INPUT_BASE + STATE_BITS, MAX_GATES = 2048 };

typedef uint16_t Wire;
typedef struct { Wire bit[STATE_BITS]; } Wiring;
typedef struct { Wire a, b; char op; } Gate;
typedef struct { Gate g[MAX_GATES]; unsigned next; bool overflow; } Logic;
typedef struct { uint8_t yes, no, cond; } Level;
typedef struct {
    unsigned length;
    int guard[4];
} Entry;
typedef struct {
    Level level[256];
    bool used[256];
    Entry entry;
    unsigned written, memory_width;
} Region;

static uint8_t branch_to(uint8_t pc, uint8_t ins) {
    return (uint8_t)(pc + ((int)(ins & 15U) ^ 8) - 8);
}

static uint8_t after(uint8_t pc, uint8_t ins) {
    return ins >= 0xf0 ? branch_to(pc, ins) : (uint8_t)(pc+1);
}

typedef struct {
    uint8_t order[256], group[256];
    bool leader[256], closed[256], picked[256];
    unsigned count;
} LoopGraph;

static LoopGraph loop_graph(const Id4Rom *rom) {
    LoopGraph g = {0};
    uint64_t reach[256][4] = {{0}};
    uint8_t next[256][2];
    unsigned incoming[256] = {0};
    bool entry[256] = {true}, target[256] = {false};
    for (unsigned pc = 0; pc < 256; ++pc) {
        uint8_t ins = rom->bytes[pc];
        next[pc][0] = after(pc,ins);
        next[pc][1] = ins >= 0xd0 ? branch_to(pc,ins) : next[pc][0];
        if (ins >= 0xd0) target[next[pc][1]] = true;
        for (unsigned k = 0; k < 2; ++k) {
            unsigned b = next[pc][k];
            reach[pc][b/64] |= UINT64_C(1) << (b%64);
            if (!k || b != next[pc][0]) ++incoming[b];
        }
    }
    for (unsigned via = 0; via < 256; ++via) {
        uint64_t flag = UINT64_C(1) << (via%64);
        for (unsigned pc = 0; pc < 256; ++pc)
            if (reach[pc][via/64] & flag)
                for (unsigned i = 0; i < 4; ++i) reach[pc][i] |= reach[via][i];
    }
    for (unsigned pc = 0; pc < 256; ++pc) {
        g.group[pc] = pc;
        g.closed[pc] = true;
        for (unsigned other = 0; other < pc; ++other) {
            if ((reach[pc][other/64] >> (other%64) & 1) && (reach[other][pc/64] >> (pc%64) & 1)) {
                g.group[pc] = other;
                break;
            }
        }
    }
    for (unsigned pc = 0; pc < 256; ++pc) for (unsigned i = 0; i < 2; ++i) {
        unsigned b = next[pc][i];
        if (g.group[pc] == g.group[b]) continue;
        g.closed[g.group[pc]] = false;
        if ((reach[0][pc/64] >> (pc%64) & 1) || !pc || !(reach[0][b/64] >> (b%64) & 1))
            entry[b] = true;
    }
    uint8_t order[256];
    bool visited[256] = {false};
    unsigned n = 0;
    Id4State s = id4_state_zero();
    for (unsigned i = 0; i < 256; ++i) {
        if (!visited[s.pc]) {
            order[n++] = s.pc;
            visited[s.pc] = true;
        }
        s = id4_step_rom(s,rom);
    }
    for (unsigned pc = 0; pc < 256; ++pc) if (!visited[pc]) order[n++] = pc;
    for (unsigned rank = 0; rank < 8; ++rank) for (unsigned i = 0; i < n; ++i) {
        unsigned pc = order[i];
        if (!(reach[pc][pc/64] >> (pc%64) & 1)) continue;
        unsigned priority = entry[pc] ? 0 : incoming[pc] > 1 ? 1 : target[pc] ? 2 : 3;
        g.leader[pc] = priority < 3;
        if (!(reach[0][pc/64] >> (pc%64) & 1)) priority += 4;
        if (priority == rank) g.order[g.count++] = pc;
    }
    return g;
}

static unsigned writes(uint8_t ins) {
    unsigned op = ins >> 4;
    if (op == 9 || op == 11) return 1;
    if ((op >= 1 && op <= 8) || op == 10) return 1U << ((ins >> 2) & 3);
    return 0;
}

static void entry_constants(Region *r, const Id4Rom *rom, unsigned head) {
    for (int i = 0; i < 4; ++i) r->entry.guard[i] = -1;
    Id4State s = id4_state_zero();
    for (unsigned i = 0; i < 256 && s.pc != head; ++i) {
        uint8_t ins = rom->bytes[s.pc];
        s = id4_step(s,ins);
        if ((ins >> 4) == 9) r->entry.guard[0] = ins & 15;
        else if ((ins >> 4) == 10) r->entry.guard[(ins >> 2)&3] = r->entry.guard[ins&3];
        else for (int i = 0; i < 4; ++i) if (writes(ins) & (1U << i)) r->entry.guard[i] = -1;
    }
    for (int i = 0; i < 4; ++i) if (s.pc != head || (r->written & (1U << i))) r->entry.guard[i] = -1;
}

static unsigned accessed_bits(uint8_t ins) {
    return ins >= 0xb0 && ins < 0xd0 ? ((ins & 15U)+1)*4 : 0;
}

static bool discover(Region *r, const Id4Rom *rom, uint8_t head) {
    memset(r, 0, sizeof *r);
    uint8_t a = head, b = head;
    unsigned forks = 0;
    for (unsigned i = 0; i < 256; ++i) {
        if (r->used[a] || r->used[b]) return false;
        r->used[a] = true;
        r->used[b] = true;
        uint8_t x = rom->bytes[a], y = rom->bytes[b];
        r->written |= writes(x) | writes(y);
        if (accessed_bits(x) > r->memory_width) r->memory_width = accessed_bits(x);
        if (accessed_bits(y) > r->memory_width) r->memory_width = accessed_bits(y);
        Level *l = &r->level[i];
        l->yes = a;
        l->no = b;
        if ((x >= 0xd0 && x < 0xf0) || (y >= 0xd0 && y < 0xf0)) {
            if (a != b) return false;
            ++forks;
            l->cond = (x >> 4) - 12;
            a = branch_to(a, x);
            ++b;
        } else {
            a = after(a, x);
            b = after(b, y);
        }
        if (a == head && b == head) {
            if (!forks || i < 3) return false;
            r->entry.length = i+1;
            entry_constants(r, rom, head);
            return true;
        }
    }
    return false;
}

static Wire gate(Logic *l, char op, Wire a, Wire b) {
    if (a > b) { Wire tmp = a; a = b; b = tmp; }
    if (a == b) return op == '^' ? 0 : a;
    if (!a) return op == '&' ? 0 : b;
    if (a == 1 && op != '^') return op == '|' ? 1 : b;
    if (op == '^' && b >= FIRST_GATE && l->g[b].op == '^') {
        if (a == l->g[b].a) return l->g[b].b;
        if (a == l->g[b].b) return l->g[b].a;
    }
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        const Gate *g = &l->g[i];
        if (g->a == a && g->b == b && g->op == op) return (Wire)i;
    }
    if (l->next == MAX_GATES) {
        l->overflow = true;
        return 0;
    }
    l->g[l->next] = (Gate){a, b, op};
    return (Wire)l->next++;
}

static void lower_op(Logic *l, Wiring *s, uint8_t ins) {
    unsigned op = ins >> 4, x = ins & 15;
    Wire *regs = s->bit + REG_BASE;
    Wire *f = s->bit + FLAG_BASE;
    Wire *a = regs + (x & 12);
    Wire *b = regs + (x & 3)*4;
    Wire *m = s->bit + x*4;
    Wire v[4];
    if (op == 0 || op >= 13) return;
    if (op == 9) {
        for (int i = 0; i < 4; ++i) regs[i] = (x >> i) & 1;
        return;
    }
    if (op == 10) { memmove(a, b, sizeof v); return; }
    if (op == 12) { memcpy(m, regs, sizeof v); return; }
    if (op == 11) {
        a = regs;
        memcpy(v, m, sizeof v);
    } else if (op == 7 || op == 8) {
        f[1] = op == 7 ? a[3] : a[0];
        for (int i = 0; i < 4; ++i) {
            int j = i + (op == 7 ? -1 : 1);
            v[i] = j < 0 || j >= 4 ? 0 : a[j];
        }
    } else if (op <= 2) {
        Wire carry = op == 2;
        for (int i = 0; i < 4; ++i) {
            Wire rhs = op == 2 ? gate(l, '^', b[i], 1) : b[i];
            Wire ab = gate(l, '^', a[i], rhs);
            v[i] = gate(l, '^', ab, carry);
            Wire pair = gate(l, '&', a[i], rhs);
            Wire propagated = gate(l, '&', ab, carry);
            Wire next = gate(l, '|', pair, propagated);
            if (i == 3) f[3] = gate(l, '^', carry, next);
            carry = next;
        }
        f[1] = carry;
    } else {
        char kind = op == 3 ? '&' : op == 4 ? '|' : '^';
        for (int i = 0; i < 4; ++i) v[i] = gate(l, kind, a[i], op == 6 ? 1 : b[i]);
    }
    memcpy(a, v, sizeof v);
    Wire any = 0;
    for (int i = 0; i < 4; ++i) any = gate(l, '|', any, v[i]);
    f[0] = gate(l, '^', any, 1);
    f[2] = v[3];
}

static bool lower_region(const Region *r, const Id4Rom *rom, Logic *l, Wiring *s) {
    l->next = FIRST_GATE;
    l->overflow = false;
    for (unsigned i = 0; i < STATE_BITS; ++i) s->bit[i] = INPUT_BASE+i;
    for (unsigned reg = 0; reg < 4; ++reg) {
        if (r->entry.guard[reg] < 0) continue;
        for (unsigned j = 0; j < 4; ++j)
            s->bit[REG_BASE + 4*reg + j] = (r->entry.guard[reg] >> j) & 1;
    }
    for (unsigned i = 0; i < r->entry.length && !l->overflow; ++i) {
        const Level *cur = &r->level[i];
        if (!cur->cond) {
            lower_op(l, s, rom->bytes[cur->yes]);
            continue;
        }
        Wire predicate = s->bit[FLAG_BASE + cur->cond - 1];
        Wiring taken = *s;
        while (i+1 < r->entry.length && r->level[i+1].yes != r->level[i+1].no) {
            const Level *pair = &r->level[++i];
            lower_op(l, &taken, rom->bytes[pair->yes]);
            lower_op(l, s, rom->bytes[pair->no]);
        }
        for (int j = 0; j < STATE_BITS; ++j) {
            Wire diff = gate(l, '^', taken.bit[j], s->bit[j]);
            Wire change = gate(l, '&', predicate, diff);
            s->bit[j] = gate(l, '^', s->bit[j], change);
        }
    }
    return !l->overflow;
}

static bool simple_inputs(const Logic *l, Wire w) {
    if (w < INPUT_BASE + RAM_BITS) return true;
    return w >= FIRST_GATE && l->g[w].op == '^' && l->g[w].b < INPUT_BASE + RAM_BITS;
}

static void scatter_input(FILE *fp, const Logic *l, const Wire *lane, unsigned width) {
    uint64_t shifts[127] = {0}, ones = 0;
    for (unsigned i = 0; i < width; ++i) {
        Wire w = lane[i];
        for (int j = 0; j < 2; ++j) {
            Wire src = w < FIRST_GATE ? (j ? 0 : w) : (j ? l->g[w].b : l->g[w].a);
            if (src == 1) ones ^= UINT64_C(1) << i;
            if (src >= INPUT_BASE) shifts[63+i+INPUT_BASE-src] ^= UINT64_C(1) << i;
        }
    }
    fprintf(fp, "(0x%016" PRIx64 "ULL", ones);
    for (int i = -63; i <= 63; ++i)
        if (shifts[i+63]) fprintf(fp, " ^ (((uint64_t)ram %s %d)&0x%016" PRIx64 "ULL)",
                                  i < 0 ? ">>" : "<<", abs(i), shifts[i+63]);
    fputs(")", fp);
}

static void emit_packed_ram(FILE *fp, const Logic *l, const Wiring *s, unsigned width, bool pack) {
    uint64_t shifts[127] = {0};
    uint64_t masks[MAX_GATES] = {0};
    Wire left[64] = {0}, right[64] = {0};
    unsigned products = 0;
    for (unsigned dst = 0; dst < width; ++dst) {
        Wire v = s->bit[dst];
        Wire terms[2] = {v, 0};
        if (v >= FIRST_GATE && l->g[v].op == '^') {
            terms[0] = l->g[v].a;
            terms[1] = l->g[v].b;
        }
        for (unsigned j = 0; j < 2; ++j) {
            Wire w = terms[j];
            if (pack && w >= FIRST_GATE && !left[dst] && l->g[w].op == '&' &&
                simple_inputs(l, l->g[w].a) && simple_inputs(l, l->g[w].b)) {
                left[dst] = l->g[w].a;
                right[dst] = l->g[w].b;
                ++products;
            } else masks[w] ^= UINT64_C(1) << dst;
        }
    }
    for (int src = 0; src < RAM_BITS; ++src) {
        uint64_t m = masks[INPUT_BASE+src];
        if (m && !(m & (m-1))) {
            int dst = __builtin_ctzll(m);
            shifts[63+dst-src] |= m;
            masks[INPUT_BASE+src] = 0;
        }
    }
    fprintf(fp, "    ram = 0ULL");
    if (products) {
        fputs("\n      ^ (", fp);
        scatter_input(fp, l, left, width);
        fputs(" & ", fp);
        scatter_input(fp, l, right, width);
        fputs(")", fp);
    }
    for (int k = -63; k <= 63; ++k) {
        if (!shifts[63+k]) continue;
        fprintf(fp, "\n      ^ (((uint64_t)ram %s %d) & 0x%016" PRIx64 "ULL)", k < 0 ? ">>" : "<<", abs(k), shifts[63+k]);
    }
    for (unsigned i = 1; i < l->next; ++i)
        if (masks[i]) fprintf(fp, "\n      ^ ((0ULL - b%u) & 0x%016" PRIx64 "ULL)", i, masks[i]);
    fprintf(fp, ";\n");
}

typedef struct {
    Logic logic;
    Region region;
    uint64_t post[257][4];
    unsigned succ[256][2], join[256], count;
    int weight[MAX_GATES];
} Flow;

static bool map_flow(Flow *g, const Id4Rom *rom, unsigned head) {
    unsigned order[256], n = 1;
    bool finish[257] = {false};
    finish[256] = true;
    order[0] = head;
    Region *r = &g->region;
    r->used[head] = true;
    unsigned forks = 0;
    for (unsigned i = 0; i < n; ++i) {
        unsigned pc = order[i];
        uint8_t op = rom->bytes[pc];
        r->written |= writes(op);
        if (accessed_bits(op) > r->memory_width) r->memory_width = accessed_bits(op);
        if (op >= 0xd0 && op < 0xf0) ++forks;
        for (unsigned a = 0; a < 2; ++a) {
            unsigned next = a && op >= 0xd0 ? branch_to((uint8_t)pc, op) : after((uint8_t)pc, op);
            g->succ[pc][a] = next == head ? 256 : next;
            if (!r->used[next]) {
                order[n++] = next;
                r->used[next] = true;
            }
        }
        for (unsigned k = 0; k < 4; ++k) g->post[pc][k] = UINT64_MAX;
    }
    if (!forks || n < 3) return false;
    bool changed;
    do {
        changed = false;
        for (unsigned j = n; j > 0; --j) {
            unsigned pc = order[j-1], a = g->succ[pc][0], b = g->succ[pc][1];
            if (!finish[pc] && (finish[a] || finish[b])) {
                finish[pc] = true;
                changed = true;
            }
            for (unsigned k = 0; k < 4; ++k) {
                uint64_t bits = g->post[a][k] & g->post[b][k];
                if (k == pc/64) bits |= UINT64_C(1) << (pc%64);
                if (g->post[pc][k] != bits) {
                    g->post[pc][k] = bits;
                    changed = true;
                }
            }
        }
    } while (changed);
    for (unsigned j = 0; j < n; ++j) {
        unsigned pc = order[j], best = 0;
        if (!finish[pc]) return false;
        g->join[pc] = 256;
        if (g->succ[pc][0] == g->succ[pc][1]) continue;
        for (unsigned i = 0; i < n; ++i) {
            unsigned p = order[i];
            if (p == pc || !(g->post[pc][p/64] & (UINT64_C(1) << (p%64)))) continue;
            unsigned size = 0;
            for (unsigned k = 0; k < 4; ++k) size += (unsigned)__builtin_popcountll(g->post[p][k]);
            if (size > best) {
                best = size;
                g->join[pc] = p;
            }
        }
    }
    entry_constants(r, rom, head);
    return true;
}

static bool lower_span(Flow *g, const Id4Rom *rom, Wiring *s, unsigned pc, unsigned end,
                       Wire active, unsigned depth, int *base, unsigned *bound) {
    Logic *l = &g->logic;
    *base = 0;
    *bound = 0;
    if (depth > 32) return false;
    while (pc != end) {
        if (pc >= 256 || ++g->count > 1024 || l->overflow) return false;
        uint8_t ins = rom->bytes[pc];
        unsigned a = g->succ[pc][0], b = g->succ[pc][1];
        ++*base;
        ++*bound;
        if (a == b) {
            lower_op(l, s, ins);
            pc = a;
            continue;
        }
        Wire pred = s->bit[FLAG_BASE + (ins >> 4) - 13];
        if (pred <= 1) {
            pc = pred ? b : a;
            continue;
        }
        unsigned join = g->join[pc];
        Wire yes = gate(l, '&', active, pred);
        Wire no = gate(l, '^', active, yes);
        Wiring taken = *s;
        int ca, cb;
        unsigned ma, mb;
        if (!lower_span(g, rom, s, a, join, no, depth+1, &ca, &ma) ||
            !lower_span(g, rom, &taken, b, join, yes, depth+1, &cb, &mb)) return false;
        for (unsigned j = 0; j < STATE_BITS; ++j) {
            Wire diff = gate(l, '^', s->bit[j], taken.bit[j]);
            s->bit[j] = gate(l, '^', s->bit[j], gate(l, '&', pred, diff));
        }
        *base += ca;
        g->weight[yes] += cb-ca;
        *bound += ma > mb ? ma : mb;
        pc = join;
    }
    return !l->overflow;
}

static bool compile_flow(Flow *g, const Id4Rom *rom, unsigned head, Wiring *s) {
    memset(g, 0, sizeof *g);
    if (!map_flow(g, rom, head)) return false;
    for (int pass = 0; pass < 2; ++pass) {
        g->count = 0;
        memset(g->weight, 0, sizeof g->weight);
        g->logic.next = FIRST_GATE;
        for (unsigned j = 0; j < STATE_BITS; ++j) s->bit[j] = INPUT_BASE+j;
        for (unsigned k = 0; k < 4; ++k) {
            int val = g->region.entry.guard[k];
            if (val >= 0) for (int i = 0; i < 4; ++i) s->bit[REG_BASE + 4*k + i] = (val >> i) & 1;
        }
        int base;
        unsigned bound;
        if (!lower_span(g, rom, s, head, 256, 1, 0, &base, &bound)) return false;
        g->weight[1] += base;
        g->region.entry.length = bound;
        if (bound < 3 || bound > 256) return false;
        if (pass) return true;
        bool fixed = false;
        for (unsigned k = 0; k < 4; ++k) {
            if (g->region.entry.guard[k] >= 0) continue;
            const Wire *bits = s->bit + REG_BASE + 4*k;
            if ((bits[0]|bits[1]|bits[2]|bits[3]) > 1) continue;
            int val = bits[0] | (bits[1]<<1) | (bits[2]<<2) | (bits[3]<<3);
            bool read = false;
            for (unsigned i = FIRST_GATE; i < g->logic.next; ++i) {
                const Gate *v = g->logic.g+i;
                if ((v->a-INPUT_BASE-REG_BASE)/4U == k || (v->b-INPUT_BASE-REG_BASE)/4U == k) read = true;
            }
            if (read) {
                g->region.entry.guard[k] = val;
                fixed = true;
            }
        }
        if (!fixed) return true;
    }
    return false;
}

static bool emit_cell(FILE *fp, const Logic *l, const Wire *bits, const int *weight, unsigned id, unsigned size) {
    bool used[MAX_GATES] = {false};
    if (bits) {
        for (unsigned i = 0; i < size; ++i) used[bits[i]] = true;
    } else {
        for (unsigned i = 1; i < l->next; ++i) used[i] = weight[i] != 0;
    }
    unsigned gates = 0;
    for (unsigned i = l->next; i > FIRST_GATE; ) {
        --i;
        if (!used[i]) continue;
        ++gates;
        used[l->g[i].a] = true;
        used[l->g[i].b] = true;
    }
    if (gates < 10) return false;
    uint64_t values[MAX_GATES] = {0, UINT64_MAX};
    static const uint64_t columns[6] = {
        UINT64_C(0xaaaaaaaaaaaaaaaa), UINT64_C(0xcccccccccccccccc),
        UINT64_C(0xf0f0f0f0f0f0f0f0), UINT64_C(0xff00ff00ff00ff00),
        UINT64_C(0xffff0000ffff0000), UINT64_C(0xffffffff00000000)
    };
    unsigned sources[6], n = 0;
    for (unsigned i = INPUT_BASE; i < FIRST_GATE; ++i) {
        if (!used[i]) continue;
        if (n == (size == 1 ? 6U : 4U)) return false;
        values[i] = columns[n];
        sources[n++] = i;
    }
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        const Gate *g = &l->g[i];
        uint64_t a = values[g->a], b = values[g->b];
        values[i] = g->op == '&' ? a & b : g->op == '|' ? a | b : a ^ b;
    }
    int result[64] = {0}, lo = 0, step = 1;
    for (unsigned x = 0; x < (1U << n); ++x) {
        if (bits) {
            for (unsigned i = 0; i < size; ++i) result[x] |= (int)((values[bits[i]] >> x) & 1) << i;
        } else {
            for (unsigned i = 1; i < l->next; ++i) result[x] += weight[i] * (int)((values[i] >> x) & 1);
            if (result[x] <= 0 || result[x] > 256) return false;
            if (!x || result[x] < lo) lo = result[x];
        }
    }
    if (!bits) {
        int divisor = 0;
        for (unsigned i = 0; i < (1U << n); ++i) {
            int delta = result[i] - lo;
            while (delta) {
                int r = divisor % delta;
                divisor = delta;
                delta = r;
            }
        }
        if (divisor) step = divisor;
    }
    uint64_t truth = 0;
    for (unsigned x = 0; x < (1U << n); ++x) {
        unsigned digit = (unsigned)((result[x]-lo)/step);
        if (digit >= (1U << size)) return false;
        truth |= (uint64_t)digit << (size*x);
    }
    if (bits) fprintf(fp, "    const uint64_t cell%u = ", id);
    else fprintf(fp, "    const uint64_t debit = %dU + %dU * ", lo, step);
    fprintf(fp, "((0x%016" PRIx64 "ULL >> (0", truth);
    for (unsigned j = 0; j < n; ++j) fprintf(fp, " | (b%u<<%u)", sources[j], size == 1 ? j : j+2);
    fprintf(fp, ")) & %uU);\n", (1U<<size)-1);
    return true;
}

static void emit_cost(FILE *fp, const Flow *g) {
    fprintf(fp, "    uint64_t debit = %dU", g->weight[1]);
    for (unsigned i = INPUT_BASE; i < g->logic.next; ++i) {
        int w = g->weight[i];
        if (!w) continue;
        uint64_t mask = 0;
        if (i < INPUT_BASE + RAM_BITS) {
            for (unsigned j = INPUT_BASE; j < INPUT_BASE + RAM_BITS; ++j)
                if (g->weight[j] == w) mask |= UINT64_C(1) << (j-INPUT_BASE);
            if (i-INPUT_BASE != (unsigned)__builtin_ctzll(mask)) continue;
        }
        fprintf(fp, " %c %uULL * ", w < 0 ? '-' : '+', (unsigned)abs(w));
        if (mask && (mask & (mask-1)))
            fprintf(fp, "__builtin_popcountll(ram & 0x%016" PRIx64 "ULL)", mask);
        else fprintf(fp, "b%u", i);
    }
    fputs(";\n", fp);
}

static void emit_kernel(FILE *fp, unsigned pc, const Region *r, const Logic *l, const Wiring *s, const Flow *flow) {
    const char *lanes[] = {"r0", "r1", "r2", "r3"};
    unsigned width = r->memory_width <= 32 ? 32 : 64;
    fprintf(fp, "static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st, uint64_t cycles) {\n", pc);
    fprintf(fp, "  uint%u_t ram=st->ram;\n", width);
    for (int i = 0; i < 4; ++i) fprintf(fp, "  uint64_t f%d=(st->flags >> %d)&1;\n", i, i);
    for (int i = 0; i < 4; ++i) fprintf(fp, "  uint64_t r%d = (st->regs >> %d) & 15;\n", i, 4*i);
    fprintf(fp, "  do {\n    const uint64_t b0=0, b1=1;\n");
    for (unsigned i = 0; i < STATE_BITS; ++i) {
        if (i < REG_BASE) fprintf(fp, "    const uint64_t b%u = ((uint64_t)ram >> %u)&1;\n", INPUT_BASE+i, i);
        else if (i < FLAG_BASE) fprintf(fp, "    const uint64_t b%u = (%s >> %u)&1;\n", INPUT_BASE+i, lanes[(i-REG_BASE)/4], i%4);
        else fprintf(fp, "    const uint64_t b%u = f%u;\n", INPUT_BASE+i, i-FLAG_BASE);
    }
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        const Gate *g = &l->g[i];
        fprintf(fp, "    const uint64_t b%u = b%u %c b%u;\n", i, g->a, g->op, g->b);
    }
    Wiring out = *s;
    bool cell[STATE_BITS/4] = {false};
    if (flow) {
        if (!emit_cell(fp, l, NULL, flow->weight, 0, 4)) emit_cost(fp, flow);
        for (unsigned pos = 0; pos < STATE_BITS; pos += 4) {
            cell[pos/4] = emit_cell(fp, l, s->bit + pos, NULL, pos, 4);
            if (cell[pos/4]) memset(out.bit+pos, 0, 4*sizeof(Wire));
        }
    }
    for (int j = 0; j < 4; ++j) {
        if (cell[REG_BASE/4+j]) {
            fprintf(fp, "    r%d = cell%d;\n", j, REG_BASE+4*j);
            continue;
        }
        const Wire *v = s->bit + REG_BASE + 4*j;
        fprintf(fp, "    %s = b%u | (b%u<<1) | (b%u<<2) | (b%u<<3);\n", lanes[j], v[0], v[1], v[2], v[3]);
    }
    for (int i = 0; i < 4; ++i) {
        if (cell[FLAG_BASE/4]) fprintf(fp, "    f%d = (cell%d>>%d)&1;\n", i, FLAG_BASE, i);
        else if (flow && emit_cell(fp, l, s->bit+FLAG_BASE+i, NULL, FLAG_BASE+i, 1))
            fprintf(fp, "    f%d = cell%d;\n", i, FLAG_BASE+i);
        else fprintf(fp, "    f%d = b%u;\n", i, s->bit[FLAG_BASE+i]);
    }
    emit_packed_ram(fp, l, &out, width, flow != NULL);
    for (unsigned pos = 0; pos < width; pos += 4)
        if (cell[pos/4]) fprintf(fp, "    ram |= cell%u << %u;\n", pos, pos);
    if (flow) {
        fputs("    cycles -= debit;\n    __asm__ volatile(\"\" : \"+r\"(cycles));\n", fp);
        fputs("#ifdef ID4_AUDIT\n    ++id4_dynamic_rounds; id4_dynamic_cycles += debit;\n#endif\n", fp);
    } else {
        fprintf(fp, "    cycles -= %u;\n", r->entry.length);
        fprintf(fp, "    __asm__ volatile(\"\" : \"+r\"(cycles));\n");
        fprintf(fp, "#ifdef ID4_AUDIT\n    ++id4_rounds; id4_region_cycles += %u;\n#endif\n", r->entry.length);
    }
    fprintf(fp, "  } while (cycles >= %u);\n", r->entry.length);
    if (width == 32) fprintf(fp, "  st->ram=(st->ram & 0xffffffff00000000ULL) | ram;\n");
    else fprintf(fp, "  st->ram=ram;\n");
    fprintf(fp, "  st->regs=r0|(r1<<4)|(r2<<8)|(r3<<12); st->flags=f0|(f1<<1)|(f2<<2)|(f3<<3);\n  return cycles;\n}\n");
}

#include "linear_exact.h"

static LoopGraph plan_regions(FILE *fp, const Id4Rom *rom, Entry *plans, bool exact) {
    LoopGraph graph = loop_graph(rom);
    for (unsigned i = 0; i < graph.count; ++i) {
        unsigned pc = graph.order[i], group = graph.group[pc];
        if (!graph.closed[group] || graph.picked[group]) continue;
        Region r;
        if (!discover(&r, rom, (uint8_t)pc)) continue;
        Logic l;
        Wiring s;
        if (!lower_region(&r, rom, &l, &s)) continue;
        if (exact) {
            if (!emit_linear_exact(fp, pc, &r, &l, &s)) continue;
            fprintf(fp,"const char id4_plan_%u[]=\"affine\";\n",pc);
        } else emit_kernel(fp, pc, &r, &l, &s, NULL);
        plans[pc] = r.entry;
        graph.picked[group] = true;
    }
    return graph;
}

static void emit_entry(FILE *fp, int pc, const Entry *r) {
    if (!r->length) return;
    fprintf(fp, "  if (cycles >= %u && f <= 15", r->length);
    for (int i = 0; i < 4; ++i) if (r->guard[i] >= 0) fprintf(fp, " && r%d == %d", i, r->guard[i]);
    fprintf(fp, ") {\n    Id4State tmp={ram,r0|(r1<<4)|(r2<<8)|(r3<<12),%d,f};\n", pc);
    fprintf(fp, "    cycles=region_%d(&tmp, cycles); ram=tmp.ram; f=tmp.flags;\n", pc);
    for (int i = 0; i < 4; ++i) fprintf(fp, "    r%d=(tmp.regs >> %d)&15;\n", i, i*4);
    fprintf(fp, "    if(!cycles){pc=%d;goto DONE;}\n    goto T_%d;\n  }\n", pc, pc);
}

#endif
