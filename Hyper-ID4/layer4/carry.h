#ifndef ID4_CARRY_H
#define ID4_CARRY_H

typedef struct {
    Entry entry;
    unsigned base, size, src, least;
    bool sub, used[256];
    uint8_t cost[16], end[16][16];
} Carry;

static unsigned return_length(const Id4Rom *rom, unsigned pc, unsigned head, bool *used) {
    unsigned n = 0;
    while (pc != head) {
        uint8_t ins = rom->bytes[pc];
        if ((ins >= 16 && ins < 0xf0) || n == 255) return 256;
        used[pc] = true;
        pc = after((uint8_t)pc,ins);
        ++n;
    }
    return n;
}

static bool certify_carry(Carry *p, const Id4Rom *rom, unsigned head) {
    memset(p,0,sizeof *p);
    for (unsigned i = 0; i < 4; ++i) p->entry.guard[i] = -1;
    p->base = rom->bytes[head] & 15;
    p->least = 256;
    uint8_t pc = (uint8_t)head;
    unsigned prefix = 0;
    for (unsigned d = 0; p->base+d < 16; ++d) {
        unsigned slot = p->base+d;
        uint8_t start = pc;
        uint8_t op = rom->bytes[(uint8_t)(pc+1)];
        if (rom->bytes[pc] != 0xb0+slot || rom->bytes[(uint8_t)(pc+2)] != 0xc0+slot ||
            ((op & 0xfc) != 0x10 && (op & 0xfc) != 0x20) || !(op & 3)) return false;
        if (!d) {
            p->src = op & 3;
            p->sub = (op >> 4) == 2;
            p->entry.guard[p->src] = 1;
        }
        if ((op & 3U) != p->src || ((op >> 4) == 2) != p->sub) return false;
        pc += 3;
        if (rom->bytes[pc] == 0x60) ++pc;
        uint8_t br = rom->bytes[pc];
        if (br < 0xd0) return false;
        bool last = br >= 0xf0;
        uint8_t a = (uint8_t)(pc+1), b = branch_to(pc,br);
        bool fall = !last && a != head && (rom->bytes[a] >> 4) == 11;
        uint8_t next = fall ? a : b;
        if (!last && (next == head || (rom->bytes[next] >> 4) != 11)) return false;
        uint8_t exit_pc = last || fall ? b : a;
        unsigned back = return_length(rom,exit_pc,head,p->used);
        for (uint8_t j = start;; ++j) {
            if (p->used[j]) return false;
            p->used[j] = true;
            ++prefix;
            if (j == pc) break;
        }
        unsigned cost = prefix + back;
        if (cost > 255) return false;
        p->cost[d] = (uint8_t)cost;
        if (cost > p->entry.length) p->entry.length = cost;
        if (cost < p->least) p->least = cost;
        for (unsigned x = 0; x < 16; ++x) {
            Id4State s = { (uint64_t)x << (slot*4), (uint16_t)(1U << (4*p->src)), start, 0 };
            for (uint8_t j = start; j != pc; ++j) s = id4_step(s,rom->bytes[j]);
            unsigned y = (x+(p->sub ? 15U : 1U)) & 15U;
            if (s.ram != (uint64_t)y << (slot*4)) return false;
            p->end[d][x] = (uint8_t)((s.flags << 4) | (s.regs & 15));
            bool propagate = !last && x == (p->sub ? 0U : 15U);
            if (id4_step(s,br).pc != (propagate ? next : exit_pc)) return false;
        }
        if (last) {
            p->size = d+1;
            return p->size >= 4;
        }
        pc = next;
    }
    return false;
}

static void emit_carry_inverse(FILE *fp, const Carry *p) {
    unsigned n = p->size;
    bool direct = p->cost[n-1] <= 16U*p->cost[0];
    for (unsigned d = 1; d < n; ++d)
        if (p->cost[d] < p->cost[d-1]) direct = false;
    if (direct && p->cost[n-1] == p->cost[0]) {
        fputs("  uint64_t lo=cycles/cost[0], debit=lo*cost[0];\n",fp);
        return;
    }
    fprintf(fp,"  const uint64_t bias=%sx;\n",p->sub ? "~" : "");
    if (direct) {
        __uint128_t period = p->cost[0];
        for (unsigned d = 1; d < n; ++d)
            period = 16*period + (p->cost[d]-p->cost[d-1]);
        __uint128_t scale = (__uint128_t)1 << (64+4*(n-1));
        uint64_t multiplier = (uint64_t)(1+(scale-1)/period);
        fprintf(fp,"  uint64_t k=(uint64_t)(((__uint128_t)cycles*0x%016" PRIx64 "ULL)>>64);\n",multiplier);
    } else {
        fprintf(fp,"  uint64_t lo=0, hi=cycles/%uU, debit=0;\n",p->least);
        fputs("  while (lo<hi) {\n    uint64_t k=lo+((hi-lo)>>1)+1;\n",fp);
    }
    bool narrow = direct && p->cost[0] > 1;
    if (narrow) fputs("  uint64_t surcharge=0;\n",fp);
    fputs("  __int128_t sum=(__int128_t)k*cost[0];\n",fp);
    for (unsigned d = 1; d < n; ++d) {
        int diff = (int)p->cost[d]-p->cost[d-1];
        if (!diff) continue;
        uint64_t low = (UINT64_C(1)<<(4*d))-1;
        if (narrow)
            fprintf(fp,"  surcharge+=%dULL*((k+(bias&0x%" PRIx64 "ULL))>>%u);\n",diff,low,4*d);
        else
            fprintf(fp,"  sum+=(__int128_t)(%d)*(__int128_t)(((__uint128_t)k+(bias&0x%" PRIx64 "ULL))>>%u);\n",diff,low,4*d);
    }
    if (narrow) fputs("  sum+=surcharge;\n",fp);
    if (!direct) {
        fputs("    if (sum<=cycles) { lo=k; debit=(uint64_t)sum; } else hi=k-1;\n  }\n",fp);
        return;
    }
    fputs("  unsigned back=sum>cycles;\n"
          "  unsigned r=(unsigned)(back ? sum-cycles-1 : cycles-sum);\n"
          "  uint64_t phase=bias+k;\n"
          "  unsigned lead=(back ? phase : ~phase)&15U;\n"
          "  unsigned count=r/cost[0]+back, extra=0;\n"
          "  if (count>lead) {\n"
          "    unsigned d=__builtin_ctzll(((phase+(back?0U:16U))&~15ULL)|stop)>>2;\n"
          "    unsigned delta=cost[d]-cost[0];\n"
          "    if (r<lead*cost[0]+cost[d]) {\n"
          "      count=lead+back; extra=back*delta;\n"
          "    } else {\n"
          "      count=(r-delta)/cost[0]+back; extra=delta;\n"
          "    }\n"
          "  }\n"
          "  uint64_t lo=back?k-count:k+count;\n"
          "  uint64_t paid=count*cost[0]+extra;\n"
          "  uint64_t debit=(uint64_t)(back?sum-paid:sum+paid);\n",fp);
}

static void emit_carry(FILE *fp, unsigned head, const Carry *p, bool exact) {
    unsigned n = p->size, shift = 4*p->base;
    uint64_t mask = UINT64_MAX >> (64-4*n);
    uint64_t sentinel = UINT64_C(1) << (4*n-4);
    const char *inv = p->sub ? "" : "~";
    char add = p->sub ? '-' : '+', undo = p->sub ? '+' : '-';
    fprintf(fp,"static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st, uint64_t cycles) {\n",head);
    fputs("  static const uint8_t cost[]={",fp);
    for (unsigned d = 0; d < n; ++d) fprintf(fp,"%s%u",d ? "," : "",p->cost[d]);
    fputs("};\n  static const uint8_t finish[][16]={\n",fp);
    for (unsigned d = 0; d < n; ++d) {
        fputs("    {",fp);
        for (unsigned x = 0; x < 16; ++x) fprintf(fp,"%s%u",x ? "," : "",p->end[d][x]);
        fputs("},\n",fp);
    }
    fprintf(fp,"  };\n  const uint64_t mask=0x%016" PRIx64 "ULL, stop=0x%016" PRIx64 "ULL;\n",mask,sentinel);
    fprintf(fp,"  uint64_t x=(st->ram>>%u)&mask;\n",shift);
    if (exact) {
        emit_carry_inverse(fp,p);
        fprintf(fp,"  x=(x%c lo)&mask; cycles-=debit;\n",add);
        fputs("  id4_exact_rounds+=lo; id4_exact_cycles+=debit;\n",fp);
    } else {
        fprintf(fp,"  do {\n    unsigned d=__builtin_ctzll(%sx | stop)>>2;\n",inv);
        fprintf(fp,"    x=(x%c1ULL)&mask;\n",add);
        fputs("    cycles-=cost[d];\n    __asm__ volatile(\"\" : \"+r\"(cycles));\n"
              "#ifdef ID4_AUDIT\n    ++id4_dynamic_rounds; id4_dynamic_cycles+=cost[d];\n#endif\n",fp);
        fprintf(fp,"  } while (cycles>=%uU);\n",p->entry.length);
    }
    fprintf(fp,"  uint64_t prev=(x%c1ULL)&mask; unsigned d=__builtin_ctzll(%sprev | stop)>>2;\n",undo,inv);
    fputs("  unsigned z=finish[d][(prev>>(4*d))&15];\n",fp);
    fprintf(fp,"  st->ram=(st->ram&~(mask<<%u))|(x<<%u);\n",shift,shift);
    fputs("  st->regs=(st->regs&0xfff0U)|(z&15U); st->flags=z>>4; return cycles;\n}\n",fp);
}

#endif
