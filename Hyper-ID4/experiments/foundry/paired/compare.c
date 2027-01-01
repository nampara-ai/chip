#define main chronicle_control_main
#include "../../chronicle/stress/control.c"
#undef main
#include "plan.h"
#include <stdlib.h>

enum { N=128 };
static uint32_t horizon[N];
static uint64_t memory[N];
static Id4State expected[N],actual[N];

static __attribute__((noipa)) Id4State query(Plan *p,uint32_t ticks,Id4State s){
    uint8_t b[PACKET];
    for(int i=0;i<16;i++)b[i]=id4_get_ram(s,i);
    b[16]=0;
    for(int i=0;i<4;i++){
        b[INPUT+i]=(uint8_t)(i==0);
        b[INPUT+4+i]=(uint8_t)(ticks>>(8*i));
    }
    if(execute(p,b,PACKET))abort();
    s.pc=b[18];s.regs=(uint16_t)(b[20]+b[21]*256);s.flags=b[17];
    s.ram=0;
    for(int i=0;i<16;i++)s.ram=id4_set_ram(s.ram,i,b[i]);
    return s;
}

int main(void){
    uint8_t image[HEADER+16*STRIDE];
    if(fread(image,1,sizeof image,stdin)!=sizeof image||image[0]!=1||image[1]!=CONTROL)return 1;
    id4_rom_init(&rom,image+16,256);
    initial.pc=image[3];initial.flags=image[6];initial.regs=(uint16_t)(image[4]+256*image[5]);
    uint64_t start=now();
    for(unsigned q=0;q<16;q++){
        Id4State s=initial;
        s.ram=(uint64_t)q<<(4*CONTROL);
        do{
            if(++costs[q]>256)return 2;
            s=id4_step_rom(s,&rom);
        }while(s.pc!=initial.pc);
        if(s.regs!=initial.regs||s.flags!=initial.flags||id4_get_ram(s,CONTROL)!=((q+1)&15))return 3;
        lap+=costs[q];
    }
    Matrix powers[32];
    powers[0]=prepare();
    for(unsigned i=1;(UINT64_C(1000000000)/lap)>>i;i++)powers[i]=square(&powers[i-1]);
    uint64_t special=now()-start;
    start=now();
    Plan *p=load_plan(image,sizeof image);
    if(!p)return 4;
    Id4State setup=query(p,1000000000,initial);
    uint64_t general=now()-start;
    if(!id4_state_eq(setup,host(1000000000,NULL,powers)))return 5;
    printf("%" PRIu64 " %" PRIu64 "\n",special,general);
    Id4JitModule mod;
    if(!jit_compile_rom(&mod,&rom))return 6;
    for(int panel=0;panel<2;panel++){
        for(int i=0;i<N;i++){
            if(scanf("%" SCNu32 " %" SCNu64,&horizon[i],&memory[i])!=2||!horizon[i]||horizon[i]>1000000000)return 7;
            initial.ram=memory[i];
            if(id4_get_ram(initial,CONTROL))return 8;
            if(!panel&&i){
                if(memory[i]!=memory[0]||horizon[i]!=horizon[0])return 9;
                expected[i]=expected[0];
            }else{
                expected[i]=initial;
                mod.fn(expected+i,horizon[i]);
                if(jit_evaluated_cycles(&mod)||jit_evaluated_rounds(&mod))return 10;
            }
            Id4State y=expected[i];
            printf("%u %u %u %" PRIu64 "\n",y.pc,y.regs,y.flags,y.ram);
        }
        for(unsigned r=0;r<=24;r++){
            uint64_t ns[2];
            for(unsigned j=0;j<2;j++){
                unsigned k=(r+j)%2;
                start=now();
                for(int i=0;i<N;i++){
                    initial.ram=memory[i];
                    actual[i]=k?query(p,horizon[i],initial):host(horizon[i],NULL,powers);
                }
                ns[k]=now()-start;
                for(int i=0;i<N;i++)if(!id4_state_eq(expected[i],actual[i]))return 11;
            }
            if(r)printf("%" PRIu64 " %" PRIu64 "\n",ns[0],ns[1]);
        }
    }
    release_plan(p);
    jit_free(&mod);
    return 0;
}
