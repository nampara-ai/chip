#define _POSIX_C_SOURCE 200809L
#include "include/hyper_id4.h"
#include <stdlib.h>
#include <stdio.h>
#include <assert.h>
#include <string.h>
#include <dlfcn.h>

int main(int argc,char **argv) {
    assert(argc==4);
    unsigned expected=(unsigned)strtoul(argv[1],NULL,10);
    unsigned force=(unsigned)strtoul(argv[2],NULL,10);
    uint8_t code[256]={0};
    size_t n=strlen(argv[3])/2;
    assert(n && n<=256 && 2*n==strlen(argv[3]));
    for(size_t j=0;j<n;++j)assert(sscanf(argv[3]+2*j,"%2hhx",code+j)==1);
    Id4Rom rom;
    id4_rom_init(&rom,code,n);
    Id4JitModule m;
    assert(jit_compile_exact(&m,&rom));
    assert(jit_expect_queries(&m,UINT64_MAX));
    unsigned *errors=dlsym(m.dl_handle,"refused");
    assert(!!errors==!!force);
    const uint64_t ticks[]={10000000,10000001,10000003};
    Id4State ref={0};
    uint64_t step=0,first=0;
    for(size_t j=0;j<sizeof ticks/sizeof *ticks;++j) {
        while(step<ticks[j]) {
            ref=id4_step_rom(ref,&rom);
            ++step;
        }
        Id4State st={0};
        m.fn(&st,step);
        assert(id4_state_eq(st,ref));
        if(force){
            assert(*errors==1 && !jit_stream_kind(&m) && !jit_stream_bytes(&m));
            assert(!jit_stream_build_ns(&m) && !jit_evaluated_cycles(&m));
        }else{
            assert(jit_stream_kind(&m)==expected && jit_stream_bytes(&m));
            assert(jit_evaluated_cycles(&m)>jit_edge_cycles(&m));
            if(j==0)first=jit_stream_build_ns(&m);
            assert(first==jit_stream_build_ns(&m));
        }
    }
    jit_free(&m);
    return 0;
}
