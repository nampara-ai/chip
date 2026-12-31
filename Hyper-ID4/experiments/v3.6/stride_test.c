#include "../../layer4/jit_compiler.c"

static const uint64_t m = UINT64_C(1)<<32;
static const uint32_t s = 0x21221211;

static uint64_t floor_total(uint64_t n, uint64_t d, uint64_t a, uint64_t b) {
    uint64_t sum = 0;
    for (;;) {
        sum += (uint64_t)((__uint128_t)n*(n-1)*(a/d)/2) + n*(b/d);
        a %= d;
        b %= d;
        uint64_t y = a*n+b;
        if (y < d) return sum;
        n = y/d;
        b = y%d;
        uint64_t t = a;
        a = d;
        d = t;
    }
}

static __uint128_t reference(uint64_t *ram, uint64_t n) {
    uint32_t start = (uint32_t)*ram;
    uint64_t bin[3] = {0};
    uint64_t left = floor_total(n%m,m,s,start+(uint64_t)s+m);
    for (uint64_t a = 0; a < m; a += 1U<<18) {
        uint64_t b = a + (1U<<18);
        uint64_t right = floor_total(n%m,m,s,start+(uint64_t)s+m-b);
        unsigned j = ((a>>18)^(a>>30))&3;
        bin[j < 2 ? j : 2] += (n/m)*(b-a)+left-right;
        left = right;
    }
    if (bin[0]+bin[1]+bin[2] != n) abort();
    __uint128_t clocks = (__uint128_t)n*71-bin[0];
    for (uint64_t d = 16; d < m; d *= 16)
        clocks -= (uint64_t)((start%d+(__uint128_t)n*(s%d))/d);
    *ram = (*ram & ~(m-1)) | (uint32_t)(start+n*s);
    for (unsigned j = 0; j < 3; ++j)
        *ram = id4_set_ram(*ram,j+8,(uint8_t)((*ram>>(32+4*j))+bin[j]));
    return clocks;
}

static bool check_floor(void) {
    unsigned cases=0;
    for (uint64_t d=1;d<=32;++d) for (uint64_t a=0;a<=2*d;++a)
        for (uint64_t b=0;b<=2*d;++b) {
            uint64_t total=0;
            for (uint64_t n=0;n<=2*d;++n) {
                if (floor_total(n,d,a,b)!=total) return false;
                total+=(n*a+b)/d;
                ++cases;
            }
        }
    printf("stride floor cases %u\n",cases);
    return true;
}

static uint64_t edge_charge(uint32_t x, uint32_t n) {
    uint64_t clocks=0;
    while (n--) {
        clocks+=71;
        for (uint64_t d=16;d<m;d*=16)
            if (x%d+s%d>=d) --clocks;
        x+=s;
        if (((x>>18)&3)==(x>>30)) --clocks;
    }
    return clocks;
}

static Id4Rom rom;
static Id4JitModule mod;
static uint64_t *cost, *rounds, *edges, *edgecost;

#ifdef STRIDE_ARTIFACT
static _Thread_local uint64_t id4_exact_rounds,id4_exact_cycles,id4_stride_edge_rounds,id4_stride_edge_cycles;
#include STRIDE_ARTIFACT
static bool check_index(void) {
    for (unsigned i=0;i<16;++i) for (unsigned a=0;a<16;++a) for (unsigned b=0;b<16;++b) {
        uint64_t x=id4_set_ram(UINT64_MAX,i,a), y=id4_set_ram(0,i,b);
        if (stride_plus(x,y)!=id4_set_ram(UINT64_MAX,i,a+b)) return false;
        if (stride_neg(x)!=id4_set_ram(UINT64_C(0x1111111111111111),i,16-a)) return false;
        if (stride_times(y,a)!=id4_set_ram(0,i,a*b)) return false;
    }
    if (stride_tab[0].cost || stride_tab[0].bins) return false;
    uint64_t full=m*71-m/4;
    for (uint64_t d=16;d<m;d*=16) full-=(m/d)*(s%d);
    if (stride_tab[stride_count].cost!=full || stride_tab[stride_count].bins) return false;
    for (unsigned i=0;i<stride_count;++i) {
        uint64_t diff=stride_tab[i+1].cost-stride_tab[i].cost;
        if (diff<63*stride_block || diff>71*stride_block) return false;
    }
    for (unsigned i=0;i<256;++i) {
        unsigned k=i==0 ? 0 : i==1 ? stride_count-1 : id4_mix64(i)%stride_count;
        uint32_t x=(k*stride_block-1U)*s;
        uint64_t diff=stride_tab[k+1].cost-stride_tab[k].cost;
        if (edge_charge(x,stride_block)!=diff) return false;
        uint64_t bins=stride_tab[k].bins;
        for (unsigned j=0;j<stride_block;++j) {
            x+=s;
            unsigned bin=((x>>18)^(x>>30))&3;
            unsigned slot=8+(bin>2?2:bin);
            bins=id4_set_ram(bins,slot,(uint8_t)((bins>>(4*slot))+1));
        }
        if (bins!=stride_tab[k+1].bins) return false;
    }
    printf("stride indexed intervals %u, direct interval checks 256, nibble checks 12288\n",stride_count);
    return true;
}

static void run_artifact(Id4State *st, uint64_t budget) {
    id4_exact_rounds=id4_exact_cycles=id4_stride_edge_rounds=id4_stride_edge_cycles=0;
    if (budget>=72 && st->pc==4 && (st->regs&0xff0)==0x210 && st->flags<=15)
        budget=region_4(st,budget);
    if (budget>10000000) abort();
    while (budget--) *st=id4_step_rom(*st,&rom);
}
#endif

static bool verify(Id4State start, uint64_t budget, bool large) {
    Id4State expected=start, actual=start;
    mod.fn(&actual,budget);
    uint64_t remain=budget;
    if (*rounds>budget/63 || *cost>budget || *edges>*rounds || *edgecost>*cost || *edges>8190 ||
        *edgecost<63*(*edges) || *edgecost>71*(*edges)) return false;
    if (large) {
        if (!*rounds || *cost<budget-141 || reference(&expected.ram,*rounds)!=*cost)
            return false;
        uint32_t x=(uint32_t)start.ram, lead=0;
        while (((x+(lead+1)*s)&4095U) && lead<*rounds) ++lead;
        uint32_t trail=(*rounds-lead)%4096;
        uint32_t y=x+(uint32_t)(*rounds-trail)*s;
        if (*edges!=lead+trail || *edgecost!=edge_charge(x,lead)+edge_charge(y,trail)) return false;
        remain-=*cost;
        if (remain<71 || remain>141) return false;
    }
    while (remain--) expected=id4_step_rom(expected,&rom);
    return id4_state_eq(expected,actual);
}

int main(int argc,char **argv) {
    if (argc!=2 && argc!=3) return 1;
    unsigned n=strlen(argv[1])/2;
    if (n>256) return 1;
    for (unsigned i=0;i<n;++i)
        if (sscanf(argv[1]+2*i,"%2hhx",&rom.bytes[i])!=1) return 1;
    if (argc==3) {
        FILE *f=fopen(argv[2],"w");
        Entry e;
        if (!f || !plan_stride(f,&rom,4,&e) || fclose(f)) return 1;
        return 0;
    }
    if (!check_floor()) return 1;
#ifdef STRIDE_ARTIFACT
    if (!check_index()) {
        fprintf(stderr,"stride index counterexample\n");
        return 8;
    }
    mod.fn=run_artifact;
    cost=&id4_exact_cycles;
    rounds=&id4_exact_rounds;
    edgecost=&id4_stride_edge_cycles;
    edges=&id4_stride_edge_rounds;
#else
    if (!jit_compile_exact(&mod,&rom)) return 1;
    char *kind=dlsym(mod.dl_handle,"id4_plan_4");
    cost=dlsym(mod.dl_handle,"id4_exact_cycles");
    rounds=dlsym(mod.dl_handle,"id4_exact_rounds");
    edges=dlsym(mod.dl_handle,"id4_stride_edge_rounds");
    edgecost=dlsym(mod.dl_handle,"id4_stride_edge_cycles");
    if (!kind || strcmp(kind,"stride") || !cost || !rounds || !edges || !edgecost) return 1;
#endif
    unsigned checks=0;
    for (unsigned i=0;i<32;++i) {
        Id4State z={id4_mix64(i),(uint16_t)((id4_mix64(i+1)&0xf00f)|0x210),4,i&15};
        uint64_t budget=i<8? UINT64_MAX-i : id4_mix64(i+2);
        if (!verify(z,budget,true)) goto bad;
        ++checks;
    }
    for (unsigned i=0;i<512;++i) {
        Id4State z={id4_mix64(i),0xf21f,4,i&15};
        for (unsigned k=0;k<4;++k) {
            if (!verify(z,(uint64_t)i,false)) goto bad;
            if (k && k<3 && *cost) goto bad;
            ++checks;
            z.regs^=k==0?16:k==1?272:256;
            if (k==2) z.flags|=16;
        }
    }
    for (unsigned i=0;i<128;++i) {
        uint32_t phase=(uint32_t)(id4_mix64(i)&~4095U)+(i%5)-2;
        Id4State z={((id4_mix64(i)&~(m-1))|((phase-1)*s)),0x210,4,i&15};
        if (!verify(z,(uint64_t)(i%7+1)*280000+i,false)) goto bad;
        ++checks;
    }
    printf("stride comparisons %u\n",checks);
    jit_free(&mod);
    return 0;
bad:
    fprintf(stderr,"stride counterexample at %u rounds=%" PRIu64 " clocks=%" PRIu64 "\n",checks,*rounds,*cost);
    jit_free(&mod);
    return 9;
}
