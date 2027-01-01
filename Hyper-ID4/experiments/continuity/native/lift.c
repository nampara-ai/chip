#include "layer4/jit_compiler.h"
#include <stdio.h>
#include <inttypes.h>
#include <limits.h>

static Id4JitModule mod;
static Id4Rom rom;
static uint64_t calls,scans;

static Id4State advance(Id4State s,uint64_t t){
    mod.fn(&s,t);
    calls++;
    return s;
}

static uint64_t near(Id4State start,uint64_t estimate,uint64_t radius){
    uint64_t lo=estimate>radius?estimate-radius:1;
    uint64_t hi=UINT64_MAX-estimate<radius?UINT64_MAX:estimate+radius;
    Id4State x=advance(start,lo);
    for(uint64_t j=lo;;j++){
        if(id4_state_eq(start,x)){
            Id4State y=advance(start,j/2);
            y=advance(y,j-j/2);
            if(id4_state_eq(start,y))return j;
        }
        if(j==hi)break;
        x=id4_step(x,rom.bytes[x.pc]);
        scans++;
    }
    return 0;
}

static uint64_t orbit(Id4State start){
    advance(start,UINT64_C(1)<<62);
    uint64_t elapsed=jit_evaluated_cycles(&mod),returns=jit_evaluated_rounds(&mod);
    if(!returns||elapsed<returns)return 0;
    for(unsigned k=1;k<64;k++){
        __uint128_t num=((__uint128_t)1<<k)*elapsed+returns/2;
        __uint128_t ticks=num/returns;
        if(ticks>UINT64_MAX)break;
        uint64_t found=near(start,(uint64_t)ticks,1024);
        if(found)return found;
    }
    return 0;
}

static int run(Id4State s,uint64_t ticks,int wide){
    const uint64_t warm=UINT64_C(1)<<16;
    uint64_t period=0,origin=0;
    if(wide||ticks>(UINT64_C(1)<<36)){
        Id4State before=advance(s,warm);
        Id4State ref=s;
        for(uint64_t j=0;j<warm;j++)ref=id4_step(ref,rom.bytes[ref.pc]);
        scans+=warm;
        if(!id4_state_eq(before,ref))return 4;
        advance(before,UINT64_C(1)<<22);
        if(jit_evaluated_cycles(&mod)<(UINT64_C(1)<<21))return 5;
        if(wide){
            origin=warm;
            s=before;
            period=orbit(s);
            if(!period)return 6;
            uint64_t m=0;
            int c;
            while((c=getchar())!=EOF){
                if(c<'0'||c>'9')return 7;
                m=(uint64_t)(((__uint128_t)m*10+(c-'0'))%period);
            }
            ticks=(uint64_t)(((__uint128_t)m+period-origin%period)%period);
        }
    }
    s=advance(s,ticks);
    uint64_t covered=jit_evaluated_cycles(&mod);
    if(covered>ticks)return 8;
    printf("%u %u %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n",
           s.pc,s.regs,s.flags,s.ram,origin,period,ticks,ticks-covered,calls,scans);
    return 0;
}

int main(void){
    uint8_t bytes[256];
    if(fread(bytes,1,256,stdin)!=256)return 1;
    unsigned pc,regs,flags,wide;
    uint64_t ram,ticks;
    if(scanf("%u %u %u %" SCNu64 " %" SCNu64 " %u:",&pc,&regs,&flags,&ram,&ticks,&wide)!=6||
       pc>255||regs>65535||flags>15||wide>1)return 2;
    Id4State start={.ram=ram,.regs=regs,.flags=flags,.pc=pc};
    id4_rom_init(&rom,bytes,256);
    if(!jit_compile_exact(&mod,&rom))return 3;
    jit_expect_queries(&mod,64);
    int result=run(start,ticks,wide);
    jit_free(&mod);
    return result;
}
