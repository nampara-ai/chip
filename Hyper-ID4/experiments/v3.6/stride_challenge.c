#include "../../layer4/jit_compiler.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>

static Id4JitModule module;

const char *load_image(const uint8_t *data, unsigned size, unsigned head) {
    Id4Rom image;
    id4_rom_init(&image,data,size);
    jit_free(&module);
    if (!jit_compile_exact(&module,&image)) return NULL;
    char entry[32];
    snprintf(entry,sizeof entry,"id4_plan_%u",head);
    const char *name=dlsym(module.dl_handle,entry);
    return name ? name : "unmarked";
}

void query(uint64_t *state, uint64_t budget) {
    Id4State s={state[3],state[1],state[0],state[2]};
    module.fn(&s,budget);
    state[0]=s.pc;
    state[1]=s.regs;
    state[2]=s.flags;
    state[3]=s.ram;
    state[4]=jit_evaluated_rounds(&module);
    state[5]=jit_evaluated_cycles(&module);
    state[6]=jit_edge_rounds(&module);
    state[7]=jit_edge_cycles(&module);
}

void unload_image(void) {
    jit_free(&module);
}

static uint64_t total(uint64_t n, uint64_t d, uint64_t a, uint64_t b) {
    if (!n) return 0;
    uint64_t integer=(uint64_t)(((__uint128_t)n*(n-1)/2)*(a/d))+n*(b/d);
    a%=d;
    b%=d;
    if (!a) return integer;
    uint64_t top=n*a+b;
    return integer+total(top/d,a,d,top%d);
}

void intervals(uint64_t m, uint64_t s, uint64_t x, uint64_t n, unsigned count,
               const uint64_t *ends, const uint32_t *events, uint64_t *out) {
    if (n>=m || x>=m || s>=m || m>(UINT64_C(1)<<32)) abort();
    uint64_t left=total(n,m,s,x+s+m);
    uint64_t sum=0;
    for (unsigned j=0;j<count;++j) {
        uint64_t right=total(n,m,s,x+s+m-ends[j]);
        uint64_t hits=left-right;
        sum+=hits;
        out[0]+=hits*(events[j]>>8);
        out[1]+=hits*(events[j]&15);
        out[2]+=hits*((events[j]>>4)&15);
        left=right;
    }
    if (sum!=n) abort();
}

uint64_t check_interval_math(void) {
    uint64_t tests=0;
    for (uint64_t d=1;d<=32;++d) for (uint64_t a=0;a<=2*d;++a)
        for (uint64_t b=0;b<=2*d;++b) {
            uint64_t direct=0;
            for (uint64_t n=0;n<=2*d;++n) {
                if (direct!=total(n,d,a,b)) return 0;
                ++tests;
                direct+=(a*n+b)/d;
            }
        }
    return tests;
}
