#include "layer4/jit_compiler.h"
#include <dlfcn.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

__extension__ typedef unsigned __int128 Wide;

typedef struct {
    unsigned w, off, down;
    uint64_t mask;
    unsigned ticks[17];
    Wide block[17], period;
} Layout;

typedef struct {
    uint64_t cycles, rounds;
} Debit;

static Id4Rom image;
static Id4JitModule modules[2];
static uint64_t calls[2], splits[2], guarded, huge, words, oracle_steps, calibrated;
static uint64_t rng = UINT64_C(0x98df34678aec);
static unsigned layouts, negatives, serial, shard, nshards = 1;
static bool quick, audit, self;
static const char *label = "reference";

static void fail(const char *why) {
    fprintf(stderr, "FAIL %s case=%u %s\n", label, serial, why);
    for (unsigned i = 0; i < image.length; ++i) fprintf(stderr, "%02x", image.bytes[i]);
    fputc('\n', stderr);
    exit(1);
}

static uint64_t random64(void) {
    rng ^= rng << 13;
    rng ^= rng >> 7;
    return rng ^= rng << 17;
}

static bool same(Id4State a, Id4State b) {
    return a.flags == b.flags && a.regs == b.regs && a.ram == b.ram && a.pc == b.pc;
}

static void show(const char *msg, Id4State s) {
    fprintf(stderr, "%s PC=%u R=%04x F=%u RAM=%016" PRIx64 "\n", msg,
            (unsigned)s.pc, (unsigned)s.regs, (unsigned)s.flags, s.ram);
}

static Id4State ref(Id4State s, unsigned code) {
    unsigned r[4];
    for (unsigned i = 0; i < 4; ++i) r[i] = s.regs >> (4*i) & 15;
    unsigned d = code / 4 % 4, arg = code % 16, src = r[arg % 4], v = r[d];
    int next = s.pc + 1, jump = s.pc + (int)arg - (arg >= 8 ? 16 : 0);
    int a = (v < 8 ? (int)v : (int)v - 16);
    int b = (src < 8 ? (int)src : (int)src - 16);
    bool nz = true;
    switch (code / 16) {
    case 0: nz = false; break;
    case 1:
        s.flags = 2*(v+src >= 16) + 8*(a+b < -8 || a+b > 7);
        r[d] = (v+src)%16;
        break;
    case 2:
        s.flags = 2*(v >= src) + 8*(a-b < -8 || a-b > 7);
        r[d] = (v+16-src)%16;
        break;
    case 3: r[d] &= src; break;
    case 4: r[d] |= src; break;
    case 5: r[d] ^= src; break;
    case 6: r[d] = 15-v; break;
    case 7: s.flags = (s.flags&8) + 2*(v>=8); r[d] = 2*v%16; break;
    case 8: s.flags = (s.flags&8) + 2*(v%2); r[d] = v/2; break;
    case 9: nz = false; r[0] = arg; break;
    case 10: nz = false; r[d] = src; break;
    case 11: d = 0; r[0] = (s.ram >> (arg*4)) & 15; break;
    case 12:
        nz = false;
        s.ram ^= (((s.ram >> (arg*4)) & 15) ^ r[0]) << (arg*4);
        break;
    case 13: nz = false; if (s.flags%2) next = jump; break;
    case 14: nz = false; if (s.flags/2%2) next = jump; break;
    case 15: nz = false; next = jump; break;
    default: fail("bad byte");
    }
    if (nz) s.flags = (s.flags & 10) + 4*(r[d] >= 8) + (r[d] == 0);
    s.regs = r[0] + 16*r[1] + 256*r[2] + 4096*r[3];
    s.pc = (uint8_t)next;
    ++oracle_steps;
    return s;
}

static Id4State step(Id4State x) {
    return ref(x, image.bytes[x.pc]);
}

static Id4State forward(Id4State x, unsigned n) {
    for (unsigned i = 0; i < n; ++i) x = step(x);
    return x;
}

static uint64_t field(Layout l, Id4State s) {
    return (s.ram >> (l.off*4)) & l.mask;
}

static Id4State place(Layout l, Id4State s, uint64_t v) {
    s.ram ^= ((v&l.mask) ^ field(l,s)) << (l.off*4);
    return s;
}

static unsigned trip(Id4State *s) {
    for (unsigned n = 1; n <= 96; ++n) {
        *s = step(*s);
        if (s->pc == 2) return n;
    }
    fail("unterminated carry");
    return 0;
}

static Layout make_layout(unsigned w, unsigned off, unsigned down) {
    uint8_t bytes[96+2] = {0x91, 0xac};
    unsigned len = 2;
    for (unsigned i = 0; i < w; ++i) {
        bytes[len++] = 0xb0+off+i;
        bytes[len++] = down ? 0x23 : 0x13;
        bytes[len++] = 0xc0+off+i;
        if (down) bytes[len++] = 0x60;
        if (i+1 < w) bytes[len++] = down ? 0xd2 : 0xe2;
        bytes[len++] = 0xfc - down - (i > 0 && i+1 < w);
    }
    id4_rom_init(&image, bytes, len);
    Layout l = {.w=w, .off=off, .down=down, .mask=UINT64_MAX >> (64-w*4)};
    for (unsigned d = 1; d <= w; ++d) {
        uint64_t suffix = (UINT64_C(1) << (4*(d-1)))-1;
        Id4State s = place(l,(Id4State){random64(),0x1000,2,0},down ? ~suffix : suffix);
        Id4State before = s;
        l.ticks[d] = trip(&s);
        if (l.ticks[d] != (5+down)*d - (d==w)) fail("trip cost");
        if (s.ram != place(l,before,field(l,before)+(down ? UINT64_MAX : 1)).ram)
            fail("layout failed word transition");
        l.block[d] = l.block[d-1]*16 + 15*l.ticks[d];
    }
    l.period = l.block[w]+l.ticks[w];
    return l;
}

static Id4State evaluate(Layout l, Id4State s, uint64_t n, Debit *record) {
    if (s.pc != 2 || s.regs>>12 != 1) fail("oracle precondition");
    uint64_t start = n, rounds = 0;
    uint64_t x = field(l,s);
    if (l.period <= n) {
        rounds = (uint64_t)(((Wide)n/l.period) << (4*l.w));
        n %= (uint64_t)l.period;
        s = place(l,s,x+(l.down ? 1 : UINT64_MAX));
        trip(&s);
    }
    for (;;) {
        uint64_t z = (l.down ? ~x : x) & l.mask;
        unsigned k = l.w-1;
        while ((z & ((UINT64_C(1)<<(4*k))-1)) != 0) --k;
        for (;;) {
            uint64_t span = UINT64_C(1) << (4*k);
            uint64_t last = x + (l.down ? 1-span : span-1);
            Id4State test = place(l,s,last);
            Wide need = l.block[k] + trip(&test);
            if (need <= n) {
                n -= (uint64_t)need;
                rounds += span;
                s = test;
                x = field(l,s);
                break;
            }
            if (!k) {
                if (record) *record = (Debit){start-n,rounds};
                return forward(s,(unsigned)n);
            }
            --k;
        }
    }
}

static Id4State block_oracle(Layout l, Id4State s, uint64_t n) {
    return evaluate(l,s,n,NULL);
}

static void calibrate(void) {
    for (unsigned code = 0; code < 256; ++code)
        for (unsigned f = 0; f < 16; ++f)
            for (unsigned digits = 0; digits < 256; ++digits) {
                unsigned a = (code/4%4)*4, b = (code%4)*4;
                unsigned r = (random64() & 65535) & ~(15U<<a) & ~(15U<<b);
                r |= (digits&15)<<a;
                if (a!=b) r |= (digits>>4)<<b;
                Id4State s = {random64(),(uint16_t)r,(uint8_t)digits,(uint8_t)f};
                if (!same(ref(s,code),id4_step(s,code))) fail("instruction model disagreement");
                ++calibrated;
            }
    Id4State s = {random64(),0x1234,123,9};
    for (unsigned bit = 0; bit < 92; ++bit) {
        Id4State m = s;
        if (bit < 64) m.ram ^= UINT64_C(1)<<bit;
        else if (bit < 80) m.regs ^= 1U<<(bit-64);
        else if (bit < 88) m.pc ^= 1U<<(bit-80);
        else m.flags ^= 1U<<(bit-88);
        if (same(s,m)) fail("comparator accepted flipped bit");
    }
}

static void load_modules(void) {
    if (self) return;
    if (!jit_compile_rom(modules,&image) || !modules[0].fn) fail("native compile");
#ifndef LEGACY_NATIVE
    if (!jit_compile_exact(modules+1,&image) || !modules[1].fn) fail("exact compile");
#endif
}

static void release_modules(void) {
    for (unsigned i = 0; i < 2; ++i)
        if (modules[i].fn) jit_free(modules+i);
}

static void check(unsigned mode, Id4State s, uint64_t n, Id4State want, bool split, uint64_t cut) {
    if (self || !modules[mode].fn) return;
    if (cut > n) fail("split beyond stop");
    Id4State got = s;
    if (split) {
        modules[mode].fn(&got, cut);
        ++splits[mode];
    }
    modules[mode].fn(&got, n-cut);
    ++calls[mode];
    if (same(want,got)) return;
    fprintf(stderr, "mode=%s n=%" PRIu64 " split=%d cut=%" PRIu64 "\n",mode?"exact":"native",n,split,cut);
    show("start",s);
    show("want",want);
    show("got",got);
    fail("state mismatch");
}

static void pair(Id4State s, unsigned n, Id4State want, bool split) {
    for (unsigned m = 0; m < 2; ++m) {
        check(m,s,n,want,false,0);
        if (split) check(m,s,n,want,true,random64()%(n+1));
    }
}

static Debit record(unsigned mode) {
    if (self || (!audit && !mode) || !modules[mode].fn) return (Debit){0,0};
    const char *names[2][2] = {{"id4_dynamic_cycles","id4_dynamic_rounds"},{"id4_exact_cycles","id4_exact_rounds"}};
    uint64_t values[2];
    for (unsigned i = 0; i < 2; ++i) {
        volatile uint64_t *v = dlsym(modules[mode].dl_handle,names[mode][i]);
        if (!v) fail(names[mode][i]);
        values[i] = *v;
    }
#ifndef LEGACY_NATIVE
    if (jit_evaluated_cycles(modules+mode) != (mode ? values[0] : 0)) fail("reported exact debit");
#endif
    return (Debit){values[0],values[1]};
}

static void observe(unsigned mode, Debit before, Debit expected) {
    if (self || (!audit && !mode) || !modules[mode].fn) return;
    Debit after = record(mode);
    if (after.cycles-before.cycles != expected.cycles || after.rounds-before.rounds != expected.rounds)
        fail(mode ? "exact debit" : "native debit");
}

static void large_cases(Layout l, Id4State s) {
    static const uint64_t far[] = {
        1000003, UINT64_C(4294967295), UINT64_C(4294967296), UINT64_C(4294967297),
        INT64_MAX, UINT64_C(1)<<63, UINT64_MAX-1, UINT64_MAX
    };
    uint64_t budgets[16];
    unsigned count = 0;
    for (unsigned j = 0; j < sizeof far/sizeof *far; ++j) budgets[count++] = far[j];
    if (l.period < UINT64_MAX) {
        budgets[count++] = (uint64_t)l.period-1;
        budgets[count++] = (uint64_t)l.period;
        budgets[count++] = (uint64_t)l.period+1;
    }
    budgets[count++] = random64() | (UINT64_C(1)<<56);
    for (unsigned i = 0; i < count; ++i) {
        uint64_t n = budgets[i];
        Debit debit;
        Id4State want = evaluate(l,s,n,&debit);
        if (!n || !same(step(block_oracle(l,s,n-1)),want)) fail("oracle local continuity");
        if (!self && modules[1].fn) {
            check(1,s,n,want,false,0);
            observe(1,(Debit){0,0},debit);
            check(1,s,n,want,true,n-1);
            check(1,s,n,want,true,random64()%n);
            check(1,s,n,want,true,1);
            Debit tail = record(1);
            if (tail.cycles>n-1 || n-tail.cycles>=2*l.ticks[l.w]) fail("resumed coverage");
            ++huge;
        }
    }
}

static void exercise(Layout l) {
    load_modules();
    ++layouts;
    unsigned limit = 2*l.ticks[l.w]+35;
    for (unsigned d = 0; d <= l.w; ++d) {
        uint64_t low = d==16 ? UINT64_MAX : (UINT64_C(1)<<(4*d))-1;
        for (unsigned f = 0; f < 16; ++f) {
            uint64_t v = (random64()|low)&l.mask;
            if (d<l.w) v &= ~(UINT64_C(1)<<(4*d));
            Id4State s = {random64(), 0x1000|(random64()&4095), 2, f};
            s = place(l,s,l.down ? ~v : v);
            Id4State actual = s;
            for (unsigned n = 0; n <= limit; ++n) {
                if (n) actual = step(actual);
                if (n == 32 || n == 33 || n == limit || n == l.ticks[d+1-(d==l.w)]) {
                    if (!same(actual,block_oracle(l,s,n))) fail("short block prediction");
                }
                pair(s,n,actual,n==31 || n==32 || n==33 || n%23==0);
            }
        }
    }
    for (unsigned q = 0; q < 256; ++q) {
        Id4State s = {random64(), (uint16_t)((random64()&4095)|((q>>4)<<12)), 2, q&15};
        unsigned n = limit+(unsigned)(random64()%110);
        pair(s,n,forward(s,n),true);
        if (q>>4 != 1 && !self) {
            observe(1,(Debit){0,0},(Debit){0,0});
            ++guarded;
        }
        s.pc = q;
        s.regs = 0x1000 | (s.regs&4095);
        pair(s,n,forward(s,n),true);
    }
    if (l.w == 4 && l.off == 0) {
        for (unsigned x = 0; x < 65536; ++x) {
            Id4State s = {random64(),0x1000|(random64()&4095),2,x%16};
            s = place(l,s,x);
            unsigned n = 33+x%47;
            Id4State direct = forward(s,n);
            if (!same(block_oracle(l,s,n),direct)) fail("16-bit word prediction");
            pair(s,n,direct,true);
            ++words;
        }
        Id4State s = {0,0x1000,2,0}, cur = s;
        for (unsigned i = 0; i < 65536; ++i) {
            unsigned n = trip(&cur);
            if (!n || field(l,cur) != ((l.down ? 65535-i : i+1)&65535)) fail("ring update");
        }
        if (!same(cur,block_oracle(l,s,(uint64_t)l.period))) fail("ring return");
    }
    Id4State s = {random64(),0x1000|(random64()&4095),2,15};
    Id4State t = forward(s,104857);
    Debit debit;
    if (!same(t,evaluate(l,s,104857,&debit))) fail("medium block prediction");
    Debit before = record(0), native = {0,0};
    Id4State x = s;
    while (104857-native.cycles >= l.ticks[l.w]) {
        native.cycles += trip(&x);
        ++native.rounds;
    }
    check(0,s,104857,t,false,0);
    observe(0,before,native);
    check(1,s,104857,t,false,0);
    observe(1,(Debit){0,0},debit);
    alarm(12);
    for (unsigned i = 0; i < 3; ++i) {
        Id4State start = i==0 ? s : place(l,s,i==1 ? 0 : UINT64_MAX);
        large_cases(l,start);
    }
    alarm(0);
    release_modules();
}

static void witness(void) {
    static const uint8_t trap[] = {
        0x91,0xac,0x17,0xb0,0x13,0xc0,0xe2,0xfc,0xb1,0x13,0xc1,0xe2,
        0xfb,0xb2,0x13,0xc2,0xe2,0xfb,0xb3,0x51,0x52,0x13,0xc3,0xfa
    };
    label="witness";
    id4_rom_init(&image,trap,sizeof trap);
    Id4State reset = {0};
    Id4State want = forward(reset,21849);
    if (!same(want,(Id4State){0x2000,0x1012,3,0})) fail("witness oracle");
    image.bytes[19] = image.bytes[20] = 0;
    if (same(want,forward(reset,21849))) fail("witness mutant accepted");
    Id4State joined = forward(reset,349539);
    id4_rom_init(&image,trap,sizeof trap);
    if (!same(joined,forward(reset,349539))) fail("mutant rejoin");
    load_modules();
    for (unsigned m = 0; m < 2; ++m) {
        check(m,reset,21849,want,false,0);
        if (m == 1) observe(1,(Debit){0,0},(Debit){0,0});
        check(m,reset,21849,want,true,21848);
        check(m,reset,349539,joined,true,349538);
        check(m,reset,349539,joined,false,0);
    }
    for (unsigned q = 0; q < 256; ++q) {
        Id4State s = {0xfff,0x100f|(q<<4),3,4};
        pair(s,33,forward(s,33),true);
    }
    release_modules();
}

static void variants(void) {
    label="variants";
    for (unsigned i = 0; i < 14; ++i) {
        Layout l = make_layout(4,0,0);
        uint8_t bytes[256] = {0};
        unsigned head=2;
        unsigned src=3;
        memcpy(bytes,image.bytes,256);
        switch (i) {
        case 0: bytes[8]=0x11; break;
        case 1: bytes[9]=0xc0; break;
        case 2: bytes[7]=0xb0; break;
        case 3: bytes[13]=0x23; break;
        case 4: bytes[11]=0xf0; break;
        case 5: bytes[10]=0xd3; break;
        case 6: bytes[5]=0xe1; break;
        case 7: bytes[6]=0x53; break;
        case 8: bytes[18]=0x10; break;
        case 9: bytes[13]=0x17; break;
        case 10:
        case 11:
            src = i-9;
            bytes[1] = 0xa0 + 4*src;
            for (unsigned j=0; j<4; ++j) bytes[3+5*j] = 0x10+src;
            break;
        default:
            memset(bytes,0,sizeof bytes);
            head = i==12 ? 250 : 255;
            for (unsigned j=2; j<image.length; ++j) bytes[(head+j-2)&255] = image.bytes[j];
            break;
        }
        id4_rom_init(&image,bytes,256);
        load_modules();
        for (unsigned q=0; q<256; ++q) {
            Id4State s = {random64(),(uint16_t)random64(),head,q&15};
            s.regs = (s.regs&~(15U<<(4*src))) | (1U<<(4*src));
            s = place(l,s,((q%16)<<12)|4095);
            pair(s,33,forward(s,33),true);
            pair(s,257,forward(s,257),true);
            if (!q && !self && modules[1].fn) {
                check(1,s,271,forward(s,271),false,0);
                if ((record(1).cycles!=0) != (i>=10)) fail("variant coverage");
            }
            s.pc = q;
            pair(s,511,forward(s,511),true);
        }
        if (i<10) ++negatives;
        release_modules();
    }
}

static void descending_costs(void) {
    label = "nonmonotone";
    uint8_t bytes[256] = {0};
    uint8_t a[]={0xb0,0x13,0xc0,0xe7,0xf8,0x00,0xfa};
    uint8_t b[]={0xb1,0x13,0xc1,0xe2,0xf8,0xb2,0x13,0xc2,0xe2,0xfb,0xb3,0x13,0xc3,0xfc};
    memcpy(bytes+10,a,sizeof a);
    memcpy(bytes+20,b,sizeof b);
    bytes[6] = bytes[254] = bytes[246] = 0xf8;
    bytes[245] = bytes[253] = 0xf7;
    bytes[5] = 0xf5;
    id4_rom_init(&image,bytes,256);
    load_modules();
    unsigned cost[4]={20,10,15,19};
    for (unsigned j=0;j<4;++j) {
        Id4State s = {j==0 ? 0 : (1U<<(4*j))-1,0x1000,10,0};
        for (unsigned i=1; i<=cost[j]; ++i) {
            s=step(s);
            if ((s.pc==10)!=(i==cost[j])) fail("nonmonotone fixture cost");
        }
    }
    for (unsigned x=0;x<256;++x) {
        Id4State s = {x<<8|255,0x1023,10,x&15};
        unsigned k = 8192 + x;
        Id4State t = s;
        Debit expected = {0,0};
        for (unsigned n=1; n<=k; ++n) {
            t = step(t);
            if (t.pc==10) {
                expected.cycles=n;
                ++expected.rounds;
            }
        }
        pair(s,k,t,true);
        check(1,s,k,t,false,0);
        observe(1,(Debit){0,0},expected);
    }
    release_modules();
}

int main(int argc,char **argv) {
    for (int i=1;i<argc;++i) {
        if (!strcmp(argv[i],"--quick")) quick=true;
        else if (!strcmp(argv[i],"--audit")) audit=true;
        else if (!strcmp(argv[i],"--self")) self=true;
        else if (!strcmp(argv[i],"--shard") && i+2<argc) {
            shard = (unsigned)strtoul(argv[++i],NULL,10);
            nshards = (unsigned)strtoul(argv[++i],NULL,10);
            if (!nshards || nshards>182 || shard>=nshards) fail("bad shard");
        } else fail("expected --self, --quick, --audit or --shard INDEX TOTAL");
    }
    calibrate();
    if (!shard) {
        witness();
        variants();
        descending_costs();
    }
    label="carry";
    for (unsigned w=4;w<=16;++w) {
        for (unsigned off=0;off<=16-w;++off) {
            for (unsigned down=0;down<2;++down) {
                unsigned key = serial++;
                if (key%nshards!=shard) continue;
                if (quick && !(w==4 && (off==0 || off==12)) && !(w==8 && off==4) && w!=16) continue;
                rng = UINT64_C(0x83cf93aba218d1) + key;
                exercise(make_layout(w,off,down));
                if (!(layouts%10)) {
                    fprintf(stderr,"checked %u layouts in shard %u\n",layouts,shard);
                    fflush(stderr);
                }
            }
        }
    }
    if (!layouts || (!quick && nshards==1 && (layouts!=182 || words!=131072))) fail("missing coverage");
    printf("PASS shard %u/%u self=%d audit=%d layouts=%u malformed=%u guard_miss=%" PRIu64 " words=%" PRIu64 "\n",
           shard,nshards,self,audit,layouts,negatives,guarded,words);
    printf("native=%" PRIu64 " native_splits=%" PRIu64 " exact=%" PRIu64 " exact_splits=%" PRIu64
           " large_budgets=%" PRIu64 " calibrated=%" PRIu64 " reference_steps=%" PRIu64 "\n",
           calls[0],splits[0],calls[1],splits[1],huge,calibrated,oracle_steps);
    return 0;
}
