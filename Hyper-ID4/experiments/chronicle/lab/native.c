#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <time.h>
#include <sys/resource.h>
#include "layer4/jit_compiler.h"
#include "payload.h"

static uint64_t clock_ns(void){
    struct timespec t;
    if(clock_gettime(CLOCK_MONOTONIC,&t))return 0;
    return (uint64_t)t.tv_sec*UINT64_C(1000000000)+(uint64_t)t.tv_nsec;
}

static Id4State host(const Id4Rom *rom,uint64_t ticks,Id4State s,const unsigned *cost){
    unsigned x[16];
    for(unsigned i=0;i<16;i++)x[i]=(s.ram>>(4*i))&15;
    while(ticks>=cost[x[CONTROL]]){
        ticks-=cost[x[CONTROL]];
        update(x);
    }
    s.ram=0;
    for(unsigned i=0;i<16;i++)s.ram|=(uint64_t)x[i]<<(4*i);
    while(ticks--)s=id4_step_rom(s,rom);
    return s;
}

int main(void){
    Id4Rom rom;
    uint8_t bytes[256];
    unsigned cost[16]={0};
    if(fread(bytes,1,256,stdin)!=256)return 1;
    uint64_t start=clock_ns();
    id4_rom_init(&rom,bytes,256);
    uint64_t init=clock_ns()-start;
    start=clock_ns();
    for(unsigned q=0;q<16;q++){
        Id4State s={.pc=ENTRY,.regs=17,.ram=(uint64_t)q<<(4*CONTROL)};
        do{
            if(++cost[q]>256)return 2;
            s=id4_step_rom(s,&rom);
        }while(s.pc!=ENTRY);
        if(s.regs!=17||s.flags!=0)return 3;
    }
    uint64_t setup=clock_ns()-start+init;
    start=clock_ns();
    Id4JitModule mod;
    if(!jit_compile_rom(&mod,&rom))return 4;
    uint64_t build=clock_ns()-start+init;
    printf("%" PRIu64 " %" PRIu64 "\n",setup,build);
    uint64_t ticks,ram;
    unsigned trial=0;
    while(scanf("%" SCNu64 " %" SCNu64,&ticks,&ram)==2){
        Id4State s={.pc=ENTRY,.regs=17,.ram=ram},a=s,b=s;
        uint64_t ns[2]={0};
        for(unsigned j=0;j<2;j++){
            unsigned k=j^(trial&1);
            start=clock_ns();
            if(k)mod.fn(&b,ticks);
            else a=host(&rom,ticks,s,cost);
            ns[k]=clock_ns()-start;
        }
        if(!id4_state_eq(a,b)||jit_evaluated_cycles(&mod))return 5;
        if(ticks<=65536||trial%128==0){
            for(uint64_t i=0;i<ticks;i++)s=id4_step_rom(s,&rom);
            if(!id4_state_eq(a,s))return 6;
        }
        printf("%" PRIu64 " %" PRIu64 " %u %u %u %" PRIu64 "\n",ns[0],ns[1],a.pc,a.regs,a.flags,a.ram);
        trial++;
    }
    struct rusage r;
    if(getrusage(RUSAGE_SELF,&r))return 7;
    printf("%ld\n",r.ru_maxrss);
    jit_free(&mod);
    return 0;
}
