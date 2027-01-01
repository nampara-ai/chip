#define _POSIX_C_SOURCE 200809L
#include "layer4/jit_compiler.h"
#include <inttypes.h>
#include <stdio.h>
#include <time.h>
#include "update.h"

typedef struct {uint8_t x[16][16];} Matrix;
static Id4Rom rom;
static unsigned costs[16];
static uint64_t lap;
static Id4State initial;

static uint64_t now(void){
    struct timespec t;
    if(clock_gettime(CLOCK_MONOTONIC,&t))return 0;
    return (uint64_t)t.tv_sec*UINT64_C(1000000000)+(uint64_t)t.tv_nsec;
}

static void unpack(uint64_t ram,unsigned *x){
    for(unsigned i=0;i<16;i++)x[i]=(ram>>(4*i))&15;
}

static void apply(const Matrix *m,unsigned *x){
    unsigned y[16]={0};
    for(unsigned i=0;i<16;i++)for(unsigned j=0;j<16;j++)y[i]+=m->x[i][j]*x[j];
    for(unsigned i=0;i<16;i++)x[i]=y[i]&15;
}

static Matrix square(const Matrix *m){
    Matrix a;
    for(unsigned i=0;i<16;i++)for(unsigned j=0;j<16;j++){
        unsigned v=0;
        for(unsigned k=0;k<16;k++)v+=m->x[i][k]*m->x[k][j];
        a.x[i][j]=v&15;
    }
    return a;
}

static Matrix prepare(void){
    Matrix m;
    for(unsigned j=0;j<16;j++){
        unsigned x[16]={0};
        if(j!=CONTROL)x[j]=1;
        for(unsigned k=0;k<16;k++)update(x);
        for(unsigned i=0;i<16;i++)m.x[i][j]=x[i];
    }
    return m;
}

static __attribute__((noipa)) Id4State host(uint64_t t,const Matrix *basis,const Matrix *powers){
    Id4State s=initial;
    unsigned x[16];
    unpack(s.ram,x);
    if(powers){
        uint64_t count=t/lap;
        t%=lap;
        for(unsigned i=0;count;i++,count>>=1)if(count&1)apply(&powers[i],x);
    }else if(basis){
        Matrix m=*basis;
        uint64_t count=t/lap;
        t%=lap;
        while(count){
            if(count&1)apply(&m,x);
            count>>=1;
            if(count)m=square(&m);
        }
    }
    while(t>=costs[x[CONTROL]]){
        t-=costs[x[CONTROL]];
        update(x);
    }
    s.ram=0;
    for(unsigned j=0;j<16;j++)s.ram|=(uint64_t)x[j]<<(4*j);
    while(t--)s=id4_step_rom(s,&rom);
    return s;
}

static void print(Id4State s){
    printf("%u %u %u %" PRIu64 "\n",s.pc,s.regs,s.flags,s.ram);
}

int main(void){
    uint8_t bytes[256];
    uint64_t end,t;
    unsigned entry;
    if(fread(bytes,1,256,stdin)!=256)return 1;
    if(scanf("%u %" SCNu64 " %" SCNu64 " %" SCNu64,&entry,&initial.ram,&end,&t)!=4||entry>255||!t||t>=end)return 2;
    initial.pc=(uint8_t)entry;
    initial.regs=17;
    id4_rom_init(&rom,bytes,256);
    Id4State s=initial,expected=initial;
    uint64_t start=now();
    for(uint64_t i=1;i<=end;i++){
        s=id4_step_rom(s,&rom);
        if(i==t)expected=s;
        if(s.pc==initial.pc&&id4_state_eq(s,initial)&&i!=end)return 3;
    }
    uint64_t scan=now()-start;
    if(!id4_state_eq(s,initial))return 4;
    print(expected);
    start=now();
    for(unsigned q=0;q<16;q++){
        Id4State z=initial;
        z.ram=(uint64_t)q<<(4*CONTROL);
        do{
            if(++costs[q]>256)return 5;
            z=id4_step_rom(z,&rom);
        }while(z.pc!=initial.pc);
        if(z.regs!=initial.regs||z.flags||((z.ram>>(4*CONTROL))&15)!=((q+1)&15))return 6;
        lap+=costs[q];
    }
    uint64_t setup=now()-start;
    start=now();
    const Matrix m=prepare();
    uint64_t extra=now()-start;
    Matrix powers[64];
    start=now();
    powers[0]=m;
    unsigned levels=1;
    for(uint64_t k=(t/lap)>>1;k;k>>=1){
        powers[levels]=square(&powers[levels-1]);
        levels++;
    }
    uint64_t index=now()-start;
    Id4JitModule mod;
    start=now();
    if(!jit_compile_rom(&mod,&rom))return 7;
    uint64_t build=now()-start;
    printf("%" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %u\n",scan,setup,extra,build,lap,index,levels);
    for(unsigned trial=0;trial<12;trial++){
        uint64_t ns[4];
        for(unsigned j=0;j<4;j++){
            unsigned method=(trial+j)%4;
            s=initial;
            start=now();
            if(!method)mod.fn(&s,t);
            else s=host(t,method==2?&m:NULL,method==3?powers:NULL);
            ns[method]=now()-start;
            if(!id4_state_eq(s,expected)||jit_evaluated_cycles(&mod))return 8;
        }
        printf("%" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n",ns[0],ns[1],ns[2],ns[3]);
    }
    jit_free(&mod);
    return 0;
}
