#ifndef ID4_STRIDE_H
#define ID4_STRIDE_H

enum { STRIDE_DIGITS = 8, STRIDE_INPUTS = 3, STRIDE_INDEX_BITS = 20, STRIDE_WORK_BITS = 26 };

typedef struct {
    unsigned clocks;
    uint64_t delta;
} StrideEvent;

typedef struct {
    Entry entry;
    uint8_t start, head, digit[STRIDE_DIGITS], input[STRIDE_INPUTS];
    unsigned known, touched, words, count, drivers, ninput, bits, offset, pitch;
    unsigned cost[STRIDE_DIGITS][2];
    uint16_t regs;
    uint32_t step, inverse;
    StrideEvent event[1 << (4*STRIDE_INPUTS)];
} Stride;

static bool stride_apply(Id4State *s, unsigned *known, unsigned *flags, uint8_t ins) {
    unsigned op = ins >> 4;
    unsigned reads = 0;
    if (op >= 1 && op <= 8) reads |= 1U << ((ins >> 2) & 3);
    if ((op >= 1 && op <= 5) || op == 10) reads |= 1U << (ins & 3);
    if (op == 12) reads |= 1;
    if ((reads & ~*known) || (op == 13 && !(*flags & 1)) || (op == 14 && !(*flags & 2)))
        return false;
    if (op == 1 || op == 2) *flags = 15;
    else if (op == 7 || op == 8) *flags |= 7;
    else if ((op >= 3 && op <= 6) || op == 11) *flags |= 5;
    *known |= writes(ins);
    *s = id4_step(*s,ins);
    return true;
}

static bool stride_setup(Stride *p, const Id4Rom *rom, uint8_t head) {
    Region r = {0};
    uint8_t queue[256] = {head};
    r.used[head] = true;
    for (unsigned n = 0, len = 1; n < len; ++n) {
        uint8_t pc = queue[n], ins = rom->bytes[pc];
        r.written |= writes(ins);
        unsigned edges = ins >= 0xd0 && ins < 0xf0 ? 2 : 1;
        for (unsigned e = 0; e < edges; ++e) {
            uint8_t next = e ? branch_to(pc,ins) : after(pc,ins);
            if (!r.used[next]) {
                queue[len++] = next;
                r.used[next] = true;
            }
        }
    }
    entry_constants(&r,rom,head);
    p->entry = r.entry;
    p->head = head;
    Id4State s = {0,0,head,0};
    for (unsigned i = 0; i < 4; ++i) if (r.entry.guard[i] >= 0) {
        s.regs = id4_set_reg(s.regs,i,(uint8_t)r.entry.guard[i]);
        p->known |= 1U << i;
    }
    unsigned flags = 0, initialized = 1;
    for (unsigned i = 0; i < 256; ++i) {
        uint8_t ins = rom->bytes[s.pc];
        unsigned op = ins >> 4;
        if (op == 11) {
            p->start = s.pc;
            p->regs = s.regs;
            p->known &= ~1U;
            p->offset = i;
            return !(r.written & ~initialized);
        }
        if (op != 0 && op != 9 && op != 10 && op != 15) return false;
        if (!stride_apply(&s,&p->known,&flags,ins)) return false;
        initialized |= writes(ins);
        if (s.pc == head) return false;
    }
    return false;
}

static bool stride_digit(Stride *p, const Id4Rom *rom, unsigned slot) {
    unsigned d = p->words;
    uint8_t next = 0;
    unsigned addend = 0;
    for (unsigned carry = 0; carry <= (d != 0); ++carry) for (unsigned x = 0; x < 16; ++x) {
        Id4State s = {(uint64_t)x << (4*slot),p->regs,p->start,(uint8_t)(2*carry)};
        unsigned known = p->known, flags = d ? 2 : 0, clocks = 0;
        for (;;) {
            uint8_t ins = rom->bytes[s.pc];
            unsigned op = ins >> 4;
            if ((writes(ins) & ~1U) || (op == 11 && (ins & 15U) != slot)) return false;
            if (!stride_apply(&s,&known,&flags,ins) || s.pc == p->head || ++clocks > 255)
                return false;
            if (op == 12) {
                if ((ins & 15U) != slot || flags != 15) return false;
                break;
            }
        }
        while (rom->bytes[s.pc] < 16 || rom->bytes[s.pc] >= 0xf0) {
            s.pc = after(s.pc,rom->bytes[s.pc]);
            if (s.pc == p->head || ++clocks > 255) return false;
        }
        if (!x) p->cost[d][carry] = clocks;
        if (!x && !carry) {
            next = s.pc;
            addend = id4_get_ram(s,slot);
        }
        unsigned sum = x + addend + carry;
        if (s.pc != next || clocks != p->cost[d][carry] ||
            id4_get_ram(s,slot) != (sum & 15) || ((s.flags >> 1) & 1U) != sum >> 4)
            return false;
    }
    p->start = next;
    p->step |= (uint32_t)addend << (4*d);
    p->drivers |= 1U << slot;
    p->digit[p->words++] = (uint8_t)slot;
    return true;
}

static bool stride_same(StrideEvent a, StrideEvent b) {
    return a.clocks == b.clocks && a.delta == b.delta;
}

static bool stride_observe(Stride *p, const Id4Rom *rom, unsigned key, unsigned initial,
                           StrideEvent *out) {
    Id4State s = {0,p->regs,p->start,0};
    unsigned known = p->known, flags = 0, bin = 16;
    bool stored = false;
    for (unsigned i = 0; i < p->ninput; ++i)
        s.ram = id4_set_ram(s.ram,p->digit[p->input[i]],(uint8_t)(key >> (4*i)));
    for (unsigned clocks = 1; clocks < 256; ++clocks) {
        uint8_t ins = rom->bytes[s.pc];
        unsigned op = ins >> 4, slot = ins & 15;
        if (op == 11) {
            if (p->drivers & (1U << slot)) {
                if (!(p->touched & (1U << slot))) {
                    if (p->ninput == STRIDE_INPUTS) return false;
                    unsigned d = 0;
                    while (p->digit[d] != slot) ++d;
                    p->input[p->ninput++] = (uint8_t)d;
                    p->touched |= 1U << slot;
                    return false;
                }
            } else if (bin == 16) {
                s.ram = id4_set_ram(s.ram,slot,(uint8_t)initial);
                bin = slot;
            } else if (bin != slot) return false;
        } else if (op == 12) {
            if (bin != slot) return false;
            stored = true;
        }
        if (!stride_apply(&s,&known,&flags,ins)) return false;
        if (s.pc == p->head) {
            if (!stored) return false;
            out->clocks = clocks;
            out->delta = (uint64_t)((id4_get_ram(s,bin)-initial)&15U) << (4*bin);
            return true;
        }
    }
    return false;
}

static bool stride_truth(Stride *p, const Id4Rom *rom) {
    p->count = 1U << (4*p->ninput);
    for (unsigned k = 0; k < p->count; ++k) for (unsigned b = 0; b < 16; ++b) {
        StrideEvent v;
        if (!stride_observe(p,rom,k,b,&v)) return false;
        if (!b) p->event[k] = v;
        else if (!stride_same(p->event[k],v)) return false;
    }
    return p->ninput != 0;
}

static StrideEvent stride_lookup(const Stride *p, uint32_t x) {
    unsigned k = 0;
    for (unsigned i = 0; i < p->ninput; ++i)
        k |= ((x >> (4*p->input[i])) & 15U) << (4*i);
    return p->event[k];
}

static bool stride_limits(Stride *p) {
    unsigned width = 4*p->words, fixed = width, longest = 0;
    for (unsigned k = 0; k < p->count; ++k) {
        if (p->event[k].clocks > longest) longest = p->event[k].clocks;
        for (unsigned bit = 0; bit < 4*p->ninput; ++bit) {
            unsigned i = 4*p->input[bit/4]+bit%4;
            if (i < fixed && !stride_same(p->event[k],p->event[k^(1U<<bit)])) fixed = i;
        }
    }
    unsigned target = width/3;
    if (target + STRIDE_INDEX_BITS < width) target = width - STRIDE_INDEX_BITS;
    p->bits = target < fixed ? target : fixed;
    if (width - p->bits > STRIDE_INDEX_BITS) return false;
    unsigned blocks = 1U << (width - p->bits);
    unsigned cell = 1U << (fixed - p->bits);
    unsigned best = blocks + 2;
    for (unsigned trial = 1; trial < blocks && trial < best; trial *= 2) {
        if (trial > 1 && trial < cell) continue;
        unsigned work = trial;
        for (unsigned i = 0; i < blocks && work < best; i += cell) {
            StrideEvent a = stride_lookup(p,i << p->bits);
            StrideEvent b = stride_lookup(p,(i-trial) << p->bits);
            if (!stride_same(a,b)) work += trial == 1 ? 1 : cell;
        }
        if (work < best) {
            p->pitch = trial;
            best = work;
        }
    }
    if ((uint64_t)best << p->bits > (UINT64_C(1) << STRIDE_WORK_BITS)) return false;
    longest += p->offset;
    for (unsigned d = 0; d < p->words; ++d)
        longest += p->cost[d][0] > p->cost[d][1] ? p->cost[d][0] : p->cost[d][1];
    p->entry.length = longest + 1;
    p->inverse = 1;
    for (unsigned n = 1; n < width; n *= 2) p->inverse *= 2U - p->step*p->inverse;
    return true;
}

static bool certify_stride(Stride *p, const Id4Rom *rom, uint8_t head) {
    memset(p,0,sizeof *p);
    if (!stride_setup(p,rom,head)) return false;
    while ((rom->bytes[p->start] >> 4) == 11) {
        unsigned slot = rom->bytes[p->start] & 15;
        if (p->drivers & (1U << slot)) break;
        if (p->words == STRIDE_DIGITS || !stride_digit(p,rom,slot)) return false;
    }
    if (!(p->step & 1)) return false;
    for (;;) {
        unsigned before = p->ninput;
        if (stride_truth(p,rom)) break;
        if (before == p->ninput) return false;
    }
    return stride_limits(p);
}

static void stride_emit_values(FILE *fp, const Stride *p) {
    unsigned w = 4*p->words, b = p->bits;
    unsigned mask = UINT32_MAX >> (32-w);
    unsigned base = p->offset;
    for (unsigned d = 0; d < p->words; ++d) base += p->cost[d][0];
    fprintf(fp,"enum { stride_bits=%u, stride_block=%u, stride_count=%u };\n",b,1U<<b,1U<<(w-b));
    fprintf(fp,"enum { stride_pitch=%u };\n",p->pitch);
    fprintf(fp,"static const uint32_t stride_mask=%uU, stride_s=%uU, stride_inv=%uU;\n",
            mask,p->step,p->inverse);
    fputs("typedef struct { uint64_t cost,bins; } StrideSum;\n"
          "static StrideSum stride_tab[stride_count+1];\n"
          "static StrideSum stride_effect(uint32_t y) {\n"
          "  static const StrideSum events[]={\n",fp);
    for (unsigned k = 0; k < p->count; ++k)
        fprintf(fp,"    {%u,0x%016" PRIx64 "ULL},\n",base+p->event[k].clocks,p->event[k].delta);
    fputs("  };\n  return events[0U",fp);
    for (unsigned i = 0; i < p->ninput; ++i)
        fprintf(fp,"|(((y>>%u)&15U)<<%u)",4*p->input[i],4*i);
    fputs("];\n}\nstatic uint64_t stride_charge(uint64_t n) {\n  uint64_t c=0; (void)n;\n",fp);
    for (unsigned d = 1; d < p->words; ++d) {
        int diff = (int)p->cost[d][1] - (int)p->cost[d][0];
        unsigned m = 1U << (4*d), s = p->step & (m-1);
        if (diff) fprintf(fp,"  c+=(uint64_t)(%d)*((n*%uU+%uU)>>%u);\n",diff,s,m-s,4*d);
    }
    fputs("  return c;\n}\nstatic uint64_t stride_extra(uint32_t y) {\n"
          "  uint64_t c=0; (void)y;\n",fp);
    for (unsigned d = 1; d < p->words; ++d) {
        int diff = (int)p->cost[d][1] - (int)p->cost[d][0];
        unsigned mask_d = (1U << (4*d))-1;
        if (diff) fprintf(fp,"  c+=(uint64_t)(%d)*((y&%uU)<%uU);\n",diff,mask_d,p->step&mask_d);
    }
    fputs("  return c;\n}\n",fp);
}

static void stride_emit_index(FILE *fp) {
    fputs("static uint64_t stride_plus(uint64_t a,uint64_t b) {\n"
          "  const uint64_t m=0x0f0f0f0f0f0f0f0fULL;\n"
          "  return (((a&m)+(b&m))&m)|(((((a>>4)&m)+((b>>4)&m))&m)<<4);\n"
          "}\n"
          "static uint64_t stride_neg(uint64_t a) { return stride_plus(~a,0x1111111111111111ULL); }\n"
          "static uint64_t stride_times(uint64_t a,uint64_t n) {\n"
          "  const uint64_t m=0x0f0f0f0f0f0f0f0fULL; n&=15;\n"
          "  return (((a&m)*n)&m)|(((((a>>4)&m)*n)&m)<<4);\n"
          "}\n"
          "static StrideSum stride_merge(StrideSum a,StrideSum b) {\n"
          "  return (StrideSum){a.cost+b.cost,stride_plus(a.bins,b.bins)};\n"
          "}\n"
          "static void __attribute__((constructor)) stride_init(void) {\n"
          "  for(uint32_t h=0;h<stride_count;++h){\n"
          "    StrideSum event=stride_effect(h<<stride_bits);\n"
          "    StrideSum prev=stride_effect(((h-stride_pitch)<<stride_bits)&stride_mask);\n"
          "    if(event.cost==prev.cost && event.bins==prev.bins) continue;\n"
          "    StrideSum diff={event.cost-prev.cost,stride_plus(event.bins,stride_neg(prev.bins))};\n"
          "    for(uint32_t v=0;v<stride_block;++v){\n"
          "      uint32_t k=(h-(((stride_s*v)&stride_mask)>>stride_bits))*stride_inv;\n"
          "      StrideSum *a=&stride_tab[k&(stride_count-1U)]; *a=stride_merge(*a,diff);\n"
          "    }\n"
          "  }\n"
          "  for(uint32_t r=0;r<stride_pitch;++r){\n"
          "    StrideSum total={0,0};\n"
          "    for(uint32_t v=0;v<stride_block;++v){\n"
          "      uint32_t y=((r<<stride_bits)+stride_s*v)&stride_mask;\n"
          "      total=stride_merge(total,stride_effect(y));\n"
          "    }\n"
          "    for(uint32_t h=r;h<stride_count;h+=stride_pitch){\n"
          "      StrideSum *a=&stride_tab[(h*stride_inv)&(stride_count-1U)];\n"
          "      if(h!=r) total=stride_merge(total,*a);\n"
          "      *a=total;\n"
          "    }\n"
          "  }\n"
          "  StrideSum acc={0,0};\n"
          "  for(uint32_t h=0;h<=stride_count;++h){\n"
          "    StrideSum block=stride_tab[h]; stride_tab[h]=acc;\n"
          "    stride_tab[h].cost+=stride_charge((uint64_t)h<<stride_bits);\n"
          "    acc=stride_merge(acc,block);\n"
          "  }\n"
          "}\n",fp);
}

static void stride_emit_query(FILE *fp, unsigned head, const Stride *p) {
    fprintf(fp,"static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st,uint64_t cycles) {\n",
            head);
    fprintf(fp,"  uint64_t budget=cycles-%uU, left=budget, ram=st->ram;\n",p->entry.length-1);
    fputs("  uint32_t x=0;\n",fp);
    for (unsigned d = 0; d < p->words; ++d)
        fprintf(fp,"  x|=((uint32_t)(ram>>%u)&15U)<<%u;\n",4*p->digit[d],4*d);
    fputs("  uint32_t phase=(x*stride_inv+1U)&stride_mask;\n"
          "  uint64_t rounds=0, edges=0, edge_cost=0;\n"
          "  for(unsigned pass=0;pass<2;++pass){\n"
          "    uint32_t limit=pass?stride_block:((-phase)&(stride_block-1U));\n"
          "    for(uint32_t i=0;i<limit;++i){\n"
          "      uint32_t y=(x+stride_s)&stride_mask;\n"
          "      StrideSum e=stride_effect(y); e.cost+=stride_extra(y);\n"
          "      if(e.cost>left) goto stride_done;\n"
          "      x=y; ram=stride_plus(ram,e.bins); left-=e.cost; edge_cost+=e.cost; ++edges;\n"
          "    }\n"
          "    if(pass) break;\n"
          "    uint32_t start=((phase+limit)&stride_mask)>>stride_bits;\n"
          "    StrideSum prefix=stride_tab[start], full=stride_tab[stride_count];\n"
          "    __uint128_t target=(__uint128_t)prefix.cost+left;\n"
          "    uint64_t periods=(uint64_t)(target/full.cost);\n"
          "    uint64_t remain=(uint64_t)(target%full.cost);\n"
          "    uint32_t lo=0,hi=stride_count;\n"
          "    while(lo+1<hi){\n"
          "      uint32_t mid=(lo+hi)/2;\n"
          "      if(stride_tab[mid].cost<=remain) lo=mid; else hi=mid;\n"
          "    }\n"
          "    StrideSum end=stride_tab[lo]; left=remain-end.cost;\n"
          "    rounds=(periods*stride_count+lo-start)<<stride_bits;\n"
          "    x=(((lo<<stride_bits)-1U)*stride_s)&stride_mask;\n"
          "    ram=stride_plus(ram,stride_plus(stride_plus(end.bins,stride_neg(prefix.bins)),\n"
          "                                    stride_times(full.bins,periods)));\n"
          "  }\n"
          "stride_done:\n"
          "  id4_stride_edge_cycles+=edge_cost; id4_stride_edge_rounds+=edges;\n"
          "  id4_exact_cycles+=budget-left; id4_exact_rounds+=rounds+edges;\n",fp);
    for (unsigned d = 0; d < p->words; ++d)
        fprintf(fp,"  ram=(ram&~(15ULL<<%u))|((uint64_t)((x>>%u)&15U)<<%u);\n",
                4*p->digit[d],4*d,4*p->digit[d]);
    fputs("  st->ram=ram; return cycles-(budget-left);\n}\n",fp);
}

static bool plan_stride(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry) {
    Stride *p = calloc(1,sizeof *p);
    if (!p) return false;
    bool ok = certify_stride(p,rom,(uint8_t)head);
    if (ok) {
        *entry = p->entry;
        stride_emit_values(fp,p);
        stride_emit_index(fp);
        stride_emit_query(fp,head,p);
    }
    free(p);
    return ok;
}

#endif
