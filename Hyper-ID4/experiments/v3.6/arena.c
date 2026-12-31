#define main archived_checks
#include "../v3.5/checks.c"
#undef main

typedef struct {
    uint64_t *plain, *dynamic, *fixed;
} Counters;

static Counters counters[2];
static uint64_t endpoints, pieces, witnessed, resets, summaries, recurrent, relations;
static const unsigned long_stop = 1000003;
static Id4State trace[131073];
static unsigned index_of[262144];

static Id4State execute(unsigned mode, Id4State s, uint64_t n) {
    Id4JitModule *m = &modules[mode];
    Counters c = counters[mode];
    if (c.plain) {
        *c.plain = *c.fixed = 0;
        if (c.dynamic) *c.dynamic = 0;
    }
    m->fn(&s,n);
    uint64_t d=jit_evaluated_cycles(m), r=jit_evaluated_rounds(m);
    uint64_t e=jit_edge_rounds(m), w=jit_edge_cycles(m);
    if ((!mode && d) || d>n || r>d || e>r || w>d || e>w || r-e>d-w ||
        (!!e != !!w) || ((r == e) != (d == w))) fail("invalid debit");
    if (c.plain && (Wide)*c.plain+*c.fixed+(c.dynamic?*c.dynamic:0)+d != n) fail("ledger mismatch");
    if (d) ++summaries;
    if (mode && n == long_stop) {
        resets = d;
        witnessed = w;
    }
    return s;
}

static void expect(Id4State a, Id4State b, const char *msg) {
    if (same(a,b)) return;
    show("actual",a);
    show("reference",b);
    fail(msg);
}

static void endpoint(Id4State start, unsigned n, Id4State want, int split) {
    for (unsigned m=0;m<2;++m) {
        Id4State got=execute(m,start,n);
        expect(got,want,"endpoint");
        ++endpoints;
        if (split) {
            unsigned a=random64()%(n+1), b=a+random64()%(n-a+1);
            got=execute(m,execute(m,execute(m,start,a),b-a),n-b);
            expect(got,want,"partition");
            ++pieces;
        }
    }
}

static void orbit_probe(void) {
    unsigned length = 0, start = 0;
    Id4State s = {0};
    for (;length<131072;++length) {
        unsigned j = id4_state_hash(s)&262143;
        while (index_of[j] && !same(trace[index_of[j]-1],s)) j=(j+1)&262143;
        if (index_of[j]) {
            start = index_of[j]-1;
            break;
        }
        index_of[j] = length+1;
        trace[length] = s;
        s = step(s);
    }
    if (length==131072 || resets < long_stop*99/100) return;
    unsigned ring=length-start;
    alarm(30);
    for (unsigned i=0;i<128;++i) {
        uint64_t n=i ? random64() | (UINT64_C(1)<<60) : UINT64_MAX;
        Id4State want=trace[start+(n-start)%ring];
        Id4State got=execute(1,(Id4State){0},n);
        expect(got,want,"full-state orbit");
        uint64_t cut=random64()%n;
        got=execute(1,execute(1,(Id4State){0},cut),n-cut);
        expect(got,want,"full-state orbit split");
        ++recurrent;
    }
    alarm(0);
}

static void continuity(void) {
    if (resets < long_stop*99/100) return;
    alarm(30);
    for (unsigned k=0;k<36;++k) {
        uint64_t n = k ? random64() | (UINT64_C(1)<<62) : UINT64_MAX;
        unsigned tail=1+random64()%4096;
        Id4State a=execute(1,(Id4State){0},n), b=execute(1,(Id4State){0},n-tail);
        expect(a,forward(b,tail),"distant scalar suffix");
        uint64_t cut = random64()%n;
        b=execute(1,(Id4State){0},cut);
        expect(execute(1,b,n-cut),a,"distant composition");
        ++relations;
    }
    alarm(0);
}

int main(int argc,char **argv) {
    if (argc==1) {
        calibrate();
        printf("calibrated=%" PRIu64 "\n",calibrated);
        return 0;
    }
    if (argc != 4) fail("arguments");
    label=argv[1];
    const char *hex=argv[2];
    unsigned size=strlen(hex)/2;
    if (!size || size>256 || size*2!=strlen(hex)) fail("hex length");
    uint8_t bytes[256];
    for (unsigned i=0;i<size;++i)
        if (sscanf(hex+2*i,"%2hhx",bytes+i)!=1) fail("hex");
    id4_rom_init(&image,bytes,size);
    rng ^= image.hash;
    load_modules();
    audit = atoi(argv[3]) != 0;
    for (unsigned i=0;i<2;++i) {
        void *dl=modules[i].dl_handle;
        counters[i]=(Counters){dlsym(dl,"id4_plain"),dlsym(dl,"id4_dynamic_cycles"),dlsym(dl,"id4_region_cycles")};
        if (!!counters[i].plain!=audit || !!counters[i].fixed!=audit) fail("audit absent");
    }
    Id4State zero = {0}, saved[257];
    saved[0]=zero;
    for (unsigned j=0;j<=256;++j) {
        if (j) saved[j]=step(saved[j-1]);
        endpoint(zero,j,saved[j],1);
    }
    for (unsigned pc=0;pc<256;++pc) {
        for (unsigned f=0;f<16;++f) {
            Id4State s={random64(),(uint16_t)random64(),pc,f};
            unsigned n=33+random64()%1024;
            endpoint(s,n,forward(s,n),1);
            s=saved[pc];
            s.flags=f;
            s.ram^=random64();
            s.regs^=(uint16_t)((random64()&15)<<(4*(f%4)));
            n=33+random64()%1024;
            endpoint(s,n,forward(s,n),1);
        }
    }
    Id4State probe=zero;
    for (unsigned i=1;i<=long_stop;++i) {
        probe=step(probe);
        if (i==long_stop || (i>=257 && (i%32749==0 || i<4096))) endpoint(zero,i,probe,1);
    }
    orbit_probe();
    continuity();
    printf("{\"name\":\"%s\",\"audit\":%d,\"comparisons\":%" PRIu64 ",\"splits\":%" PRIu64
           ",\"steps\":%" PRIu64 ",\"debit\":%" PRIu64 ",\"edge\":%" PRIu64
           ",\"accelerated_calls\":%" PRIu64 ",\"orbit\":%" PRIu64 ",\"continuity\":%" PRIu64 ",\"plans\":{",
           label,audit,endpoints,pieces,oracle_steps,resets,witnessed,summaries,recurrent,relations);
    unsigned found=0;
    for (unsigned h=0;h<256;++h) {
        char key[32];
        snprintf(key,sizeof key,"id4_plan_%u",h);
        const char *p=dlsym(modules[1].dl_handle,key);
        if (p) printf("%s\"%u\":\"%s\"",found++ ? "," : "",h,p);
    }
    puts("}}");
    release_modules();
    return 0;
}
