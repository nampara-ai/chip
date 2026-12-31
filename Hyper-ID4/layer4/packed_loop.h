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

static unsigned writes(uint8_t ins) {
    unsigned op = ins >> 4;
    if (op == 9 || op == 11) return 1;
    if ((op >= 1 && op <= 8) || op == 10) return 1U << ((ins >> 2) & 3);
    return 0;
}

static void entry_constants(Region *r, const Id4Rom *rom, unsigned head) {
    for (int i = 0; i < 4; ++i) r->entry.guard[i] = -1;
    for (unsigned pc = 0; pc < head; ++pc) {
        uint8_t ins = rom->bytes[pc];
        if (ins >= 0xd0) {
            for (int i = 0; i < 4; ++i) r->entry.guard[i] = -1;
            return;
        }
        if ((ins >> 4) == 9) r->entry.guard[0] = ins & 15;
        else if ((ins >> 4) == 10) r->entry.guard[(ins >> 2)&3] = r->entry.guard[ins&3];
        else for (int i = 0; i < 4; ++i) if (writes(ins) & (1U << i)) r->entry.guard[i] = -1;
    }
    for (int i = 0; i < 4; ++i) if (r->written & (1U << i)) r->entry.guard[i] = -1;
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

static void emit_packed_ram(FILE *fp, const Logic *l, const Wiring *s, unsigned width) {
    uint64_t shifts[127] = {0};
    uint64_t masks[MAX_GATES] = {0};
    for (unsigned dst = 0; dst < width; ++dst) {
        Wire v = s->bit[dst];
        Wire terms[2] = {v, 0};
        if (v >= FIRST_GATE && l->g[v].op == '^') {
            terms[0] = l->g[v].a;
            terms[1] = l->g[v].b;
        }
        for (unsigned j = 0; j < 2; ++j) {
            masks[terms[j]] ^= UINT64_C(1) << dst;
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
    for (int k = -63; k <= 63; ++k) {
        if (!shifts[63+k]) continue;
        fprintf(fp, "\n      ^ (((uint64_t)ram %s %d) & 0x%016" PRIx64 "ULL)", k < 0 ? ">>" : "<<", abs(k), shifts[63+k]);
    }
    for (unsigned i = 1; i < l->next; ++i)
        if (masks[i]) fprintf(fp, "\n      ^ ((0ULL - b%u) & 0x%016" PRIx64 "ULL)", i, masks[i]);
    fprintf(fp, ";\n");
}

static void emit_kernel(FILE *fp, unsigned pc, const Region *r, const Logic *l, const Wiring *s) {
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
    for (int j = 0; j < 4; ++j) {
        const Wire *v = s->bit + REG_BASE + 4*j;
        fprintf(fp, "    %s = b%u | (b%u<<1) | (b%u<<2) | (b%u<<3);\n", lanes[j], v[0], v[1], v[2], v[3]);
    }
    for (int i = 0; i < 4; ++i) fprintf(fp, "    f%d = b%u;\n", i, s->bit[FLAG_BASE+i]);
    emit_packed_ram(fp, l, s, width);
    fprintf(fp, "    cycles -= %u;\n", r->entry.length);
    fprintf(fp, "    __asm__ volatile(\"\" : \"+r\"(cycles));\n");
    fprintf(fp, "#ifdef ID4_AUDIT\n    ++id4_rounds; id4_region_cycles += %u;\n#endif\n", r->entry.length);
    fprintf(fp, "  } while (cycles >= %u);\n", r->entry.length);
    if (width == 32) fprintf(fp, "  st->ram=(st->ram & 0xffffffff00000000ULL) | ram;\n");
    else fprintf(fp, "  st->ram=ram;\n");
    fprintf(fp, "  st->regs=r0|(r1<<4)|(r2<<8)|(r3<<12); st->flags=f0|(f1<<1)|(f2<<2)|(f3<<3);\n  return cycles;\n}\n");
}

static void plan_regions(FILE *fp, const Id4Rom *rom, Entry *plans) {
    bool member[256] = {false}, candidate[256] = {false};
    for (int i = 0; i < 256; ++i) {
        uint8_t ins = rom->bytes[i];
        if (ins >= 0xd0 && (ins & 8)) candidate[branch_to((uint8_t)i, ins)] = true;
    }
    for (int pc = 0; pc < 256; ++pc) {
        if (!candidate[pc] || member[pc]) continue;
        Region r;
        if (!discover(&r, rom, (uint8_t)pc)) continue;
        Logic l;
        Wiring s;
        if (!lower_region(&r, rom, &l, &s)) continue;
        for (int j = 0; j < 256; ++j) member[j] |= r.used[j];
        plans[pc] = r.entry;
        emit_kernel(fp, (unsigned)pc, &r, &l, &s);
    }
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
