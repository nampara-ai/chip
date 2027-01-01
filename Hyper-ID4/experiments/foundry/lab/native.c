#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <inttypes.h>
#include <time.h>
#include "plan.h"
#include "layer4/jit_compiler.h"

static uint64_t now(void){
    struct timespec t;
    if(clock_gettime(CLOCK_MONOTONIC,&t))return 0;
    return (uint64_t)t.tv_sec*1000000000+(uint64_t)t.tv_nsec;
}
static Id4State unpack(const uint8_t *io){
    Id4State s={0,(uint16_t)(io[20]+256*io[21]),io[18],io[17]};
    for(int i=0;i<16;i++)s.ram=id4_set_ram(s.ram,i,io[i]);
    return s;
}
int main(void){
    uint8_t image[HEADER+256*STRIDE],initial[PACKET]={0},io[PACKET];
    if(fread(image,1,HEADER,stdin)!=HEADER)return 1;
    size_t n=HEADER+(image[0]==1?16:256)*STRIDE;
    if(fread(image+HEADER,1,n-HEADER,stdin)!=n-HEADER||fread(initial,1,16,stdin)!=16)return 2;
    uint32_t deadline;
    if(scanf("%" SCNu32,&deadline)!=1||!deadline)return 3;
    initial[INPUT]=1;
    for(int i=0;i<4;i++)initial[INPUT+4+i]=(uint8_t)(deadline>>(8*i));
    Id4State s=unpack(initial);
    s.pc=image[3];s.regs=(uint16_t)(image[4]+256*image[5]);s.flags=image[6];
    Id4Rom rom;
    id4_rom_init(&rom,image+16,256);
    Id4State y=s;
    uint64_t start=now();
    for(uint64_t i=1;i<=deadline;i++){
        y=id4_step_rom(y,&rom);
        if(y.pc==s.pc&&id4_state_eq(y,s))return 4;
    }
    uint64_t scan=now()-start;
    start=now();
    Id4JitModule mod;
    if(!jit_compile_rom(&mod,&rom))return 5;
    uint64_t jit=now()-start;
    start=now();
    Plan *p=load_plan(image,n);
    uint64_t load=now()-start;
    if(!p)return 6;
    printf("%u %u %u %" PRIu64 "\n",y.pc,y.regs,y.flags,y.ram);
    printf("%" PRIu64 " %" PRIu64 " %" PRIu64 "\n",scan,jit,load);
    for(unsigned i=0;i<13;i++){
        uint64_t ns[2];
        Id4State z=s;
        memcpy(io,initial,sizeof io);
        for(unsigned j=0;j<2;j++){
            unsigned which=(i+j)%2;
            start=now();
            if(which){
                if(execute(p,io,sizeof io))return 7;
            }else mod.fn(&z,deadline);
            ns[which]=now()-start;
        }
        if(!id4_state_eq(z,y)||!id4_state_eq(unpack(io),y)||jit_evaluated_cycles(&mod)||jit_evaluated_rounds(&mod))return 8;
        printf("%" PRIu64 " %" PRIu64 "\n",ns[0],ns[1]);
    }
    uint64_t ram;
    while(scanf("%" SCNu32 " %" SCNu64,&deadline,&ram)==2){
        Id4State test=s;
        test.ram=ram;
        mod.fn(&test,deadline);
        if(jit_evaluated_cycles(&mod)||jit_evaluated_rounds(&mod))return 9;
        printf("%u %u %u %" PRIu64 "\n",test.pc,test.regs,test.flags,test.ram);
    }
    jit_free(&mod);
    release_plan(p);
    return 0;
}
