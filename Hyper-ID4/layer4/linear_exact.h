#ifndef ID4_LINEAR_EXACT_H
#define ID4_LINEAR_EXACT_H

static bool emit_linear_exact(FILE *fp, unsigned pc, const Region *r, const Logic *l, const Wiring *s) {
    if (l->overflow || !r->entry.length) return false;
    for (unsigned i = 0; i < 4; ++i) {
        int v = r->entry.guard[i];
        if (v < 0) continue;
        for (unsigned j = 0; j < 4; ++j)
            if (s->bit[REG_BASE + 4*i + j] != ((v >> j) & 1)) return false;
    }

    bool used[MAX_GATES] = {false};
    for (unsigned i = 0; i < STATE_BITS; ++i)
        if (s->bit[i] != INPUT_BASE + i) used[s->bit[i]] = true;
    for (unsigned i = l->next; i > FIRST_GATE;) {
        const Gate *g = &l->g[--i];
        if (used[i]) used[g->a] = used[g->b] = true;
    }

    unsigned pos[64], n = 0;
    uint64_t form[MAX_GATES] = {0};
    unsigned char offset[MAX_GATES] = {0, 1};
    for (unsigned i = 0; i < STATE_BITS; ++i) {
        if (!used[INPUT_BASE + i]) continue;
        if (n == 64) return false;
        pos[n] = i;
        form[INPUT_BASE + i] = UINT64_C(1) << n;
        ++n;
    }
    if (!n) return false;
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        const Gate *g = &l->g[i];
        if (g->op != '^' || offset[g->a] > 1 || offset[g->b] > 1) {
            offset[i] = 2;
            continue;
        }
        form[i] = form[g->a] ^ form[g->b];
        offset[i] = offset[g->a] ^ offset[g->b];
    }
    uint64_t columns[65] = {0};
    for (unsigned i = 0; i < n; ++i) {
        Wire w = s->bit[pos[i]];
        if (offset[w] > 1) return false;
        columns[n] |= (uint64_t)offset[w] << i;
        for (unsigned j = 0; j < n; ++j)
            columns[j] |= ((form[w] >> j) & 1) << i;
    }

    fprintf(fp, "static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st, uint64_t cycles) {\n", pc);
    fprintf(fp, "  static const uint64_t powers[64][%u] = {\n", n+1);
    for (unsigned i = 0; i < 64; ++i) {
        uint64_t next[65] = {0};
        next[n] = columns[n];
        fputs("    {", fp);
        for (unsigned j = 0; j <= n; ++j) {
            fprintf(fp, "0x%016" PRIx64 "ULL,", columns[j]);
            for (uint64_t x = columns[j]; x; x &= x-1)
                next[j] ^= columns[__builtin_ctzll(x)];
        }
        fputs("},\n", fp);
        memcpy(columns, next, sizeof columns);
    }
    fputs("  };\n", fp);
    fprintf(fp, "  if (cycles < %u) return cycles;\n", 2*r->entry.length);
    fprintf(fp, "  uint64_t rounds=cycles/%u-1, x=0;\n", r->entry.length);
    for (unsigned pass = 0; pass < 2; ++pass) {
        if (pass) {
            fputs("  for(uint64_t m=rounds; m; m &= m-1) {\n"
                  "    const uint64_t *p=powers[__builtin_ctzll(m)];\n", fp);
            fprintf(fp, "    uint64_t y=p[%u];\n", n);
            fputs("    for(; x; x &= x-1) y ^= p[__builtin_ctzll(x)];\n"
                  "    x=y;\n  }\n", fp);
        }
        for (unsigned i = 0; i < n;) {
            unsigned a = pos[i], j = i+1;
            unsigned base = a < REG_BASE ? 0 : a < FLAG_BASE ? REG_BASE : FLAG_BASE;
            unsigned end = a < REG_BASE ? REG_BASE : a < FLAG_BASE ? FLAG_BASE : STATE_BITS;
            const char *field = a < REG_BASE ? "ram" : a < FLAG_BASE ? "regs" : "flags";
            while (j < n && pos[j] < end && pos[j] == pos[j-1]+1) ++j;
            uint64_t mask = UINT64_MAX >> (64-(j-i));
            if (pass) {
                fprintf(fp, "  st->%s=(st->%s & ~0x%" PRIx64 "ULL) | (((x >> %u) & 0x%" PRIx64 "ULL) << %u);\n",
                        field, field, mask << (a-base), i, mask, a-base);
            } else {
                fprintf(fp, "  x |= (((uint64_t)st->%s >> %u) & 0x%" PRIx64 "ULL) << %u;\n",
                        field, a-base, mask, i);
            }
            i = j;
        }
    }
    fprintf(fp, "  uint64_t spent=rounds*%u;\n", r->entry.length);
    fputs("  id4_exact_rounds+=rounds; id4_exact_cycles+=spent;\n  return cycles-spent;\n}\n", fp);
    return true;
}

#endif
