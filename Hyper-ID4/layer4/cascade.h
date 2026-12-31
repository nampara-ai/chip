#ifndef ID4_CASCADE_H
#define ID4_CASCADE_H

typedef struct {
    uint8_t slot, next[16], event[16], cost[16];
} Digit;

typedef struct {
    Entry entry;
    Digit digit[16];
    unsigned count, prefix, history, reads, fields;
    bool ram;
} Cascade;

static bool digit_stage(Cascade *p, const Id4Rom *rom, unsigned head, unsigned pc,
                        uint16_t inputs, unsigned *successor) {
    uint8_t ins = rom->bytes[pc];
    unsigned digit = p->ram ? ins & 15 : (ins >> 2) & 3;
    if (p->fields & (1U << digit)) return false;
    if (p->ram ? (ins >> 4) != 11 : (ins >> 4) != 1 && (ins >> 4) != 2) return false;
    p->fields |= 1U << digit;
    Digit *d = &p->digit[p->count];
    d->slot = digit;
    unsigned local = p->ram ? 0 : digit;
    unsigned bound = 0;
    *successor = head;
    for (unsigned x = 0; x < 16; ++x) {
        Id4State s = {.regs = inputs, .pc = (uint8_t)pc};
        if (p->ram) s.ram = id4_set_ram(0,digit,x);
        else s.regs = id4_set_reg(inputs,digit,x);
        bool carry = false, full = false;
        unsigned cost = 0;
        do {
            uint8_t byte = rom->bytes[s.pc];
            unsigned op = byte >> 4, src = byte & 3, dst = (byte >> 2) & 3;
            if (cost && (p->ram ? op == 11 : ((op == 1 || op == 2) && dst != local))) break;
            if (cost == 255 || (op == 14 && !carry)) return false;
            if (!p->ram && op == 11) return false;
            if ((op >= 1 && op <= 5) || op == 10) {
                if (src != local) p->reads |= 1U << src;
            }
            if (op == 1 || op == 2) full = true;
            if (full || op == 7 || op == 8) carry = true;
            if (op == 12 && (!p->ram || (byte & 15) != digit)) return false;
            if (writes(byte) & ~(1U << local)) return false;
            s = id4_step(s,byte);
            ++cost;
        } while (s.pc != head);
        if (!p->count && !full) return false;
        if (s.pc != head) {
            if (*successor != head && *successor != s.pc) return false;
            *successor = s.pc;
        }
        d->next[x] = p->ram ? id4_get_ram(s,digit) : id4_get_reg(s,digit);
        d->event[x] = s.pc != head;
        d->cost[x] = cost;
        if (cost > bound) bound = cost;
    }
    p->entry.length += bound;
    ++p->count;
    return true;
}

static bool bounded_history(Cascade *p, const Id4Rom *rom, unsigned head) {
    unsigned changed = 1;
    unsigned pc = head;
    for (unsigned j = 0; j < p->prefix; ++j) {
        uint8_t ins = rom->bytes[pc];
        changed |= writes(ins);
        if ((ins >> 4) == 12) changed |= 1U << (4 + (ins & 15));
        pc = after(pc,ins);
    }
    if (changed & (p->reads | (p->fields << 4))) return false;
    unsigned t[20];
    for (unsigned i = 0; i < 20; ++i) t[i] = (changed >> i & 1U) * 15U;
    for (unsigned n = 1; n <= 80; ++n) {
        pc = head;
        for (unsigned j = 0; j < p->prefix; ++j) {
            uint8_t ins = rom->bytes[pc];
            unsigned op = ins >> 4, d = (ins >> 2) & 3, s = ins & 3, m = 4 + (ins & 15);
            if (op == 1 || op == 2) t[d] = (t[d] | t[s]) ? 15 : 0;
            else if (op >= 3 && op <= 5) t[d] |= t[s];
            else if (op == 7) t[d] = (t[d] << 1) & 15;
            else if (op == 8) t[d] >>= 1;
            else if (op == 9) t[0] = 0;
            else if (op == 10) t[d] = t[s];
            else if (op == 11) t[0] = t[m];
            else if (op == 12) t[m] = t[0];
            else if (op != 0 && op != 6 && op != 15) return false;
            pc = after(pc,ins);
        }
        t[0] = 0;
        unsigned residual = 0;
        for (unsigned i = 1; i < 20; ++i) residual |= t[i];
        if (!residual) {
            p->history = n;
            return true;
        }
    }
    return false;
}

static bool certify_cascade(Cascade *p, const Id4Rom *rom, unsigned head) {
    Id4State seed = id4_state_zero();
    for (unsigned j = 0; j < 256 && seed.pc != head; ++j) seed = id4_step_rom(seed,rom);
    unsigned start = head;
    bool seen[256] = {false};
    for (unsigned prefix = 0; !seen[start]; ++prefix) {
        seen[start] = true;
        uint8_t ins = rom->bytes[start];
        unsigned op = ins >> 4;
        if (op == 13 || op == 14) break;
        if (op == 11 || (!prefix && (op == 1 || op == 2))) {
            memset(p,0,sizeof *p);
            p->prefix = p->entry.length = prefix;
            p->history = 1;
            p->ram = op == 11;
            unsigned pc = start;
            do {
                unsigned next;
                if (!digit_stage(p,rom,head,pc,seed.regs,&next)) { pc = 256; break; }
                pc = next;
            } while (pc != head && p->count < 16);
            if (pc == head && p->count >= 2 &&
                (p->ram ? bounded_history(p,rom,head) : !(p->reads & p->fields))) {
                for (unsigned i = 0; i < 4; ++i)
                    p->entry.guard[i] = (p->reads & (1U << i)) ? id4_get_reg(seed,i) : -1;
                return true;
            }
        }
        start = after(start,ins);
    }
    return false;
}

static void emit_orbit(FILE *fp, const Digit *d, unsigned u) {
    unsigned visited[16] = {0}, value[17] = {u}, cost[17] = {0}, event[17] = {0};
    unsigned j = 0;
    while (!visited[value[j]]) {
        unsigned x = value[j];
        visited[x] = j+1;
        value[j+1] = d->next[x];
        cost[j+1] = cost[j]+d->cost[x];
        event[j+1] = event[j]+d->event[x];
        ++j;
    }
    unsigned a = visited[value[j]]-1;
    fprintf(fp,"    {%u,%u,%u,%u,{",a,j-a,cost[j]-cost[a],event[j]-event[a]);
    for (unsigned k = 0; k < j; ++k) fprintf(fp,"%u,",cost[k]);
    fputs("},{",fp);
    for (unsigned k = 0; k < j; ++k) fprintf(fp,"%u,",event[k]);
    fputs("},{",fp);
    for (unsigned k = 0; k < j; ++k) fprintf(fp,"%u,",value[k]);
    fputs("}},\n",fp);
}

static bool plan_cascade(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry) {
    Cascade p;
    if (!certify_cascade(&p,rom,head)) return false;
    *entry = p.entry;
    const char *field = p.ram ? "ram" : "regs";
    fprintf(fp,"static __uint128_t cascade_%u(uint64_t *word,uint64_t n,int apply) {\n"
            "  typedef struct { uint16_t pre, period, weight, sent, cost[16]; uint8_t event[16], value[16]; } Orbit;\n"
            "  static const Orbit table[%u][16]={\n",head,p.count);
    for (unsigned i = 0; i < p.count; ++i) {
        fputs("  {\n",fp);
        for (unsigned u = 0; u < 16; ++u) emit_orbit(fp,&p.digit[i],u);
        fputs("  },\n",fp);
    }
    fputs("  };\n  static const uint8_t offset[]={",fp);
    for (unsigned i = 0; i < p.count; ++i) fprintf(fp,"%u,",4*p.digit[i].slot);
    fprintf(fp,"};\n  __uint128_t total=(__uint128_t)n*%u;\n"
            "  for(unsigned i=0;i<%u && n;++i) {\n"
            "    unsigned b=offset[i]; const Orbit *r=&table[i][(*word>>b)&15];\n"
            "    uint64_t q=n<r->pre?0:(n-r->pre)/r->period;\n"
            "    unsigned j=n-q*r->period;\n"
            "    total+=(__uint128_t)q*r->weight+r->cost[j];\n"
            "    n=q*r->sent+r->event[j];\n"
            "    if(apply) *word=(*word&~(15ULL<<b))|((uint64_t)r->value[j]<<b);\n"
            "  }\n  return total;\n}\n",p.prefix,p.count);
    fprintf(fp,"static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st,uint64_t cycles) {\n"
            "  uint64_t word=st->%s, lo=0, hi=cycles/%u;\n"
            "  while(lo<hi) {\n"
            "    uint64_t n=lo+((hi-lo)>>1)+1;\n"
            "    if(cascade_%u(&word,n,0)<=cycles) lo=n; else hi=n-1;\n"
            "  }\n"
            "  if(lo<=%u) return cycles;\n"
            "  lo-=%u; uint64_t debit=cascade_%u(&word,lo,1);\n"
            "  st->%s=word; id4_exact_rounds+=lo; id4_exact_cycles+=debit; return cycles-debit;\n}\n",
            head,field,p.prefix+1,head,p.history,p.history,head,field);
    return true;
}

#endif
