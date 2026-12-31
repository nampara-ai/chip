#include "layer4/jit_compiler.c"
#include <assert.h>

static unsigned graphs, cyclic, modules, checks, hits, misses;
static uint64_t splits;

static void verify(const Id4Rom *rom) {
    LoopGraph g=loop_graph(rom);
    bool path[256][256]={{false}}, found[256]={false};
    assert(g.count<=256);
    for (unsigned j=0;j<g.count;++j) {
        unsigned pc=g.order[j];
        assert(!found[pc]);
        found[pc]=true;
    }
    for (unsigned pc=0;pc<256;++pc) {
        uint8_t queue[256]={pc};
        unsigned count=1;
        for (unsigned i=0;i<count;++i) {
            for (unsigned f=0;f<4;f+=3) {
                Id4State start={.pc=queue[i],.flags=f};
                unsigned dest=id4_step_rom(start,rom).pc;
                if (path[pc][dest]) continue;
                path[pc][dest]=true;
                if (dest!=pc) {
                    assert(count<256);
                    queue[count++]=dest;
                }
            }
        }
    }
    for (unsigned pc=0;pc<256;++pc) {
        bool closed=true;
        assert(found[pc]==path[pc][pc]);
        for (unsigned j=0;j<256;++j) {
            bool same=j==pc || (path[pc][j] && path[j][pc]);
            assert(same==(g.group[j]==g.group[pc]));
            if (path[pc][j] && !same) closed=false;
        }
        assert(g.closed[g.group[pc]]==closed);
    }
    cyclic+=g.count;
    ++graphs;
}

static void exhaust(void) {
    Id4Rom r={0};
    for (unsigned k=0;k<256;++k) {
        for (unsigned pc=0;pc<256;++pc)
            r.bytes[pc]=(uint8_t)(5*pc+k);
        verify(&r);
    }
    static const uint8_t op[]={0x00,0xd0,0xd1,0xdf,0xe7,0xf0,0xf7,0xf8};
    for (unsigned j=0;j<sizeof op;++j) {
        memset(r.bytes,op[j],256);
        verify(&r);
    }
}

static void match(Id4JitModule *m, const Id4Rom *rom, Id4State init, unsigned budget, int hit) {
    Id4State want=init, got=init, twice=init;
    for (unsigned i=0;i<budget;++i) want=id4_step_rom(want,rom);
    m->fn(&got,budget);
    assert(id4_state_eq(got,want));
    uint64_t debit=jit_evaluated_cycles(m);
    assert(debit<=budget);
    if (hit==1) { assert(debit>0); ++hits; }
    if (hit==0) { assert(debit==0); ++misses; }
    unsigned k=budget/3;
    m->fn(&twice,k);
    m->fn(&twice,budget-k);
    assert(id4_state_eq(twice,want));
    ++splits;
    ++checks;
}

static void run(const Id4Rom *r, unsigned head, bool multi) {
    verify(r);
    for (int exact=0;exact<2;++exact) {
        Id4JitModule m;
        assert(exact?jit_compile_exact(&m,r):jit_compile_rom(&m,r));
        ++modules;
        if (exact) {
            char symbol[48];
            snprintf(symbol,sizeof symbol,"id4_plan_%u",head);
            char *name=dlsym(m.dl_handle,symbol);
            assert(name && !strcmp(name,"affine"));
            if (multi) {
                name=dlsym(m.dl_handle,"id4_plan_248");
                assert(name && !strcmp(name,"affine"));
            }
        }
        for (unsigned pc=0;pc<256;++pc) for (unsigned f=0;f<16;++f) {
            unsigned x=pc*16+f;
            Id4State init={id4_mix64(x),x,pc,f};
            match(&m,r,init,577+(x%61),exact?-1:0);
        }
        for (unsigned x=0;x<256;++x) {
            Id4State init={(id4_mix64(x)&~UINT64_C(15))|(x&15),0x4617,head,x>>4};
            for (unsigned k=0;k<144;++k)
                match(&m,r,init,k,exact?-1:0);
            match(&m,r,init,1009,exact);
            if (!multi) {
                init.regs^=0x20;
                match(&m,r,init,1009,0);
            } else {
                init.pc=248;
                match(&m,r,init,1009,exact);
            }
        }
        match(&m,r,id4_state_zero(),100003,exact);
        jit_free(&m);
    }
}

static void loops(void) {
    Id4Rom wrap={.bytes={0xf3,0xf0,0,0x91,0xa4,0xb0,0x70,0xe3,0xf3,0,0x51,0xc0}};
    unsigned at=12;
    while (at+7<255) {
        wrap.bytes[at]=0xf7;
        at+=7;
    }
    wrap.bytes[at]=(uint8_t)(0xf0+255-at);
    wrap.bytes[255]=0xf6;
    for (unsigned i=0;i<256;++i)
        assert(wrap.bytes[i]<0xd0 || !(wrap.bytes[i]&8));
    run(&wrap,5,false);
    static const uint8_t code[]={0xb0,0x70,0xe3,0xf3,0,0x60,0xc0,0xf9};
    Id4Rom dual={.bytes={0xd8}};
    memcpy(dual.bytes+1,code,sizeof code);
    memcpy(dual.bytes+248,code,sizeof code);
    run(&dual,1,true);
}

int main(void) {
    exhaust();
    loops();
    printf("graphs %u, cyclic vertices %u, modules %u, state comparisons %u, splits %"PRIu64
           ", required exact hits %u, required zero debits %u\n",
           graphs,cyclic,modules,checks,splits,hits,misses);
    return 0;
}
