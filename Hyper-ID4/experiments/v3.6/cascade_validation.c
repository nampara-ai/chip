#ifdef CASCADE_ARTIFACT
#include "include/id4_state.h"
#include <stdio.h>

static _Thread_local uint64_t id4_exact_rounds, id4_exact_cycles;
typedef struct {
    __uint128_t (*summary)(uint64_t *,uint64_t,int);
    uint64_t (*region)(Id4State *,uint64_t);
    unsigned ram;
    uint8_t bytes[256];
} Test;
#include CASCADE_ARTIFACT

int main(void) {
    uint64_t q[7];
    size_t len;
    while ((len=fread(q,1,sizeof q,stdin))) {
        if (len!=sizeof q || q[0]>=sizeof tests/sizeof *tests) return 1;
        const Test *t=tests+q[0];
        Id4State s={q[1],q[2],q[3],q[4]};
        uint64_t a=t->ram?s.ram:s.regs, b=a;
        __uint128_t price=t->summary(&a,q[5],0), charge=t->summary(&b,q[5],1);
        id4_exact_rounds=id4_exact_cycles=0;
        uint64_t left=t->region(&s,q[6]);
        if (left<=8192)
            for (uint64_t j=0;j<left;++j) s=id4_step(s,t->bytes[s.pc]);
        uint64_t out[]={a,(uint64_t)price,price>>64,b,(uint64_t)charge,charge>>64,
                        s.ram,s.regs,s.pc,s.flags,id4_exact_rounds,id4_exact_cycles,left};
        if (fwrite(out,sizeof out,1,stdout)!=1) return 2;
    }
    return !feof(stdin) || ferror(stdin) || fflush(stdout)!=0;
}
#else
#include "layer4/jit_compiler.c"

int main(int argc, char **argv) {
    if (argc!=4) return 1;
    unsigned n=strlen(argv[1])/2, head=atoi(argv[2]);
    if (!n || n>256 || head>=n || n*2!=strlen(argv[1])) return 2;
    uint8_t code[256];
    for (unsigned j=0;j<n;++j)
        if (sscanf(argv[1]+2*j,"%2hhx",code+j)!=1) return 3;
    Id4Rom rom;
    id4_rom_init(&rom,code,n);
    if (!strcmp(argv[3],"emit")) {
        Entry entry;
        if (!plan_cascade(stdout,&rom,head,&entry)) return 4;
        return fflush(stdout)!=0;
    }
    if (strcmp(argv[3],"jit")) return 5;
    Id4JitModule m;
    if (!jit_compile_exact(&m,&rom)) return 6;
    char key[40];
    snprintf(key,sizeof key,"id4_plan_%u",head);
    const char *plan=dlsym(m.dl_handle,key);
    if (!plan || strcmp(plan,"cascade")) return 7;
    uint64_t q[5];
    size_t len;
    while ((len=fread(q,1,sizeof q,stdin))) {
        if (len!=sizeof q) return 8;
        Id4State s={q[0],q[1],q[2],q[3]};
        m.fn(&s,q[4]);
        uint64_t out[]={s.ram,s.regs,s.pc,s.flags,jit_evaluated_rounds(&m),jit_evaluated_cycles(&m)};
        if (fwrite(out,sizeof out,1,stdout)!=1) return 9;
    }
    jit_free(&m);
    return !feof(stdin) || ferror(stdin) || fflush(stdout)!=0;
}
#endif
