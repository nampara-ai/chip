#ifndef ID4_CONTROLLER_H
#define ID4_CONTROLLER_H

enum { CTL_RAM = 4, CTL_FLAG = CTL_RAM + 16, CTL_FIELDS = CTL_FLAG + 4, CTL_BITS = 16 };

typedef struct {
    Entry entry;
    unsigned mask, bits;
} Controller;

static void controller_effect(uint8_t ins, unsigned *read, unsigned *write) {
    unsigned op = ins >> 4, arg = ins & 15;
    unsigned d = 1U << (arg >> 2), s = 1U << (arg & 3);
    unsigned m = 1U << (CTL_RAM + arg);
    *read = 0;
    *write = writes(ins);
    if (op >= 1 && op <= 8) {
        *read = d | (op <= 5 ? s : 0);
        *write |= (op <= 2 ? 15U : op >= 7 ? 7U : 5U) << CTL_FLAG;
    } else if (op == 10) *read = s;
    else if (op == 11) {
        *read = m;
        *write |= 5U << CTL_FLAG;
    } else if (op == 12) {
        *read = 1;
        *write = m;
    } else if (op == 13 || op == 14) *read = 1U << (CTL_FLAG + op - 13);
}

static bool controller_domain(Controller *c, const Id4Rom *rom, unsigned head) {
    unsigned reach[256] = {0}, done[256] = {0}, returning = 0, live = 0, changed = 0;
    reach[head] = (1U << (CTL_FIELDS+1)) - 1;
    bool more;
    do {
        more = false;
        for (unsigned pc = 0; pc < 256; ++pc) {
            if (reach[pc] == done[pc]) continue;
            more = true;
            done[pc] = reach[pc];
            unsigned read, write;
            uint8_t ins = rom->bytes[pc];
            controller_effect(ins, &read, &write);
            live |= read & reach[pc];
            changed |= write;
            unsigned out = reach[pc] & ~write;
            unsigned next[2] = {after(pc,ins), branch_to(pc,ins)};
            unsigned count = ins >= 0xd0 && ins < 0xf0 ? 2 : 1;
            for (unsigned k = 0; k < count; ++k) {
                if (next[k] == head) returning |= out;
                else reach[next[k]] |= out;
            }
        }
    } while (more);
    if (!returning) return false;
    live |= changed & returning;
    Region r = {.written = changed & 15U};
    entry_constants(&r,rom,head);
    for (unsigned i = 0; i < 4; ++i) {
        if (!(live & (1U << i))) r.entry.guard[i] = -1;
        if (r.entry.guard[i] >= 0) live &= ~(1U << i);
    }
    c->entry = r.entry;
    c->mask = live;
    c->bits = 4U * __builtin_popcount(live & ((1U << CTL_FLAG)-1)) + __builtin_popcount(live >> CTL_FLAG);
    return c->bits <= CTL_BITS;
}

static Id4State controller_input(const Controller *c, unsigned head, unsigned x) {
    Id4State s = {.pc = head};
    for (unsigned i = 0; i < 4; ++i)
        if (c->entry.guard[i] >= 0) s.regs = id4_set_reg(s.regs,i,c->entry.guard[i]);
    for (unsigned m = c->mask; m; m &= m-1) {
        unsigned i = __builtin_ctz(m);
        if (i < CTL_RAM) s.regs = id4_set_reg(s.regs,i,x & 15);
        else if (i < CTL_FLAG) s.ram = id4_set_ram(s.ram,i-CTL_RAM,x & 15);
        else s.flags |= (x & 1U) << (i-CTL_FLAG);
        x >>= i < CTL_FLAG ? 4 : 1;
    }
    return s;
}

static unsigned controller_index(const Controller *c, Id4State s) {
    unsigned value = 0, shift = 0;
    for (unsigned m = c->mask; m; m &= m-1) {
        unsigned i = __builtin_ctz(m);
        unsigned v = i < CTL_RAM ? id4_get_reg(s,i) :
                     i < CTL_FLAG ? id4_get_ram(s,i-CTL_RAM) : (s.flags >> (i-CTL_FLAG)) & 1U;
        value |= v << shift;
        shift += i < CTL_FLAG ? 4 : 1;
    }
    return value;
}

static bool controller_fill(Controller *c, const Id4Rom *rom, unsigned head, uint8_t *edges) {
    for (unsigned x = 0; x < (1U << c->bits); ++x) {
        Id4State s = controller_input(c,head,x);
        unsigned cost = 0;
        do {
            if (cost == UINT8_MAX) return false;
            s = id4_step_rom(s,rom);
            ++cost;
        } while (s.pc != head);
        unsigned y = controller_index(c,s);
        edges[3*x] = y;
        edges[3*x+1] = y >> 8;
        edges[3*x+2] = cost;
        if (cost > c->entry.length) c->entry.length = cost;
    }
    return true;
}

static void controller_projection(FILE *fp, const Controller *c, bool restore) {
    unsigned shift = 0;
    for (unsigned m = c->mask; m; m &= m-1) {
        unsigned i = __builtin_ctz(m);
        unsigned pos = i < CTL_RAM ? 4*i : i < CTL_FLAG ? 4*(i-CTL_RAM) : i-CTL_FLAG;
        const char *field = i < CTL_RAM ? "regs" : i < CTL_FLAG ? "ram" : "flags";
        unsigned mask = i < CTL_FLAG ? 15 : 1;
        if (restore)
            fprintf(fp,"  st->%s=(st->%s & ~(%uULL<<%u)) | (((x>>%u)&%uULL)<<%u);\n",field,field,mask,pos,shift,mask,pos);
        else
            fprintf(fp,"  x|=((st->%s>>%u)&%uU)<<%u;\n",field,pos,mask,shift);
        shift += i < CTL_FLAG ? 4 : 1;
    }
}

static void emit_controller(FILE *fp, const Controller *c, unsigned head, const uint8_t *edges) {
    unsigned n = 1U << c->bits;
    fprintf(fp,
        "typedef struct { uint16_t next[%u][%u]; uint32_t cost[%u][%u], lap[%u], weight[%u]; } Controller%u;\n"
        "static Controller%u graph%u;\n"
        "static __attribute__((constructor)) void init_controller%u(void) {\n"
        "  Controller%u *g=&graph%u; enum { B=%u, N=%u };\n"
        "  static const unsigned char edges[3*N]=\n",
        c->bits+1,n,c->bits+1,n,n,n,head,head,head,head,head,head,c->bits,n);
    for (unsigned i = 0; i < 3*n; ++i) {
        if (!(i%96)) fputc('"',fp);
        fprintf(fp,"\\%03o",(unsigned)edges[i]);
        if (i%96 == 95 || i+1 == 3*n) fputs("\"\n",fp);
    }
    fputs(
        "  ;\n"
        "  for(unsigned x=0;x<N;++x) {\n"
        "    g->next[0][x]=edges[3*x] | (edges[3*x+1]<<8); g->cost[0][x]=edges[3*x+2];\n"
        "  }\n"
        "  for(unsigned j=0;j<B;++j) for(unsigned x=0;x<N;++x) {\n"
        "    unsigned y=g->next[j][x];\n"
        "    g->next[j+1][x]=g->next[j][y]; g->cost[j+1][x]=g->cost[j][x]+g->cost[j][y];\n"
        "  }\n"
        "  for(unsigned x=0;x<N;++x) {\n"
        "    unsigned y=g->next[B][x];\n"
        "    if(g->lap[y]) continue;\n"
        "    unsigned z=y, count=0, sum=0;\n"
        "    do { ++count; sum+=g->cost[0][z]; z=g->next[0][z]; } while(z!=y);\n"
        "    do { g->lap[z]=count; g->weight[z]=sum; z=g->next[0][z]; } while(z!=y);\n"
        "  }\n"
        "}\n",fp);
    fprintf(fp,
        "static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st, uint64_t cycles) {\n"
        "  const Controller%u *g=&graph%u; enum { B=%u, N=%u, R=%u };\n"
        "  unsigned x=0; uint64_t left=cycles-R, rounds=0;\n",
        head,head,head,c->bits,n,c->entry.length);
    controller_projection(fp,c,false);
    fputs(
        "  if(g->cost[B][x]<=left) {\n"
        "    left-=g->cost[B][x]; x=g->next[B][x];\n"
        "    uint64_t q=left/g->weight[x];\n"
        "    rounds=N+q*g->lap[x]; left-=q*g->weight[x];\n"
        "  }\n"
        "  for(int j=B-1;j>=0;--j) if(g->cost[j][x]<=left) {\n"
        "    left-=g->cost[j][x]; x=g->next[j][x]; rounds+=1U<<j;\n"
        "  }\n",fp);
    controller_projection(fp,c,true);
    fputs("  id4_exact_rounds+=rounds; id4_exact_cycles+=cycles-R-left; return left+R;\n}\n",fp);
}

static bool plan_controller(FILE *fp, const Id4Rom *rom, unsigned head, Entry *entry) {
    Controller c;
    if (!controller_domain(&c,rom,head)) return false;
    uint8_t *edges = malloc(3U << c.bits);
    if (!edges) return false;
    bool accepted = controller_fill(&c,rom,head,edges);
    if (accepted) {
        emit_controller(fp,&c,head,edges);
        *entry = c.entry;
    }
    free(edges);
    return accepted;
}

#endif
