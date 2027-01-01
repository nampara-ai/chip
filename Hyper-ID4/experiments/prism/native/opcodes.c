#include "id4_state.h"
#include <stdio.h>
#include <stdlib.h>

typedef struct { uint8_t byte[16]; } Reply;
_Static_assert(sizeof(Reply)==16,"packet size");

static unsigned op,u,t,clocks,damaged,wraps;
static unsigned coverage[16][16];

static void need(bool ok) {
    if(!ok){
        fprintf(stderr,"opcode mismatch %u %u %u\n",op,u,t);
        exit(1);
    }
}

static bool matches(Reply r,Id4State s,unsigned elapsed,unsigned writes,unsigned events,unsigned entry) {
    for(unsigned j=0;j<8;j++)if(r.byte[j]!=(uint8_t)(s.ram>>(8*j)))return false;
    return r.byte[8]==(s.flags<<4|id4_get_reg(s,0))&&r.byte[9]==0&&r.byte[10]==elapsed&&
           r.byte[11]==0&&r.byte[12]==writes&&r.byte[13]==writes&&r.byte[14]==events&&r.byte[15]==entry;
}

static void check(const uint8_t rom[256],Reply r) {
    unsigned entry=u%2?0:255;
    Id4State s={.pc=(uint8_t)entry,.regs=(uint16_t)(t%16),.flags=(uint8_t)(t/16)};
    for(int i=1;i<=3;i++)s.regs=id4_set_reg(s.regs,i,(uint8_t)(u+5*(i-1)));
    for(int i=0;i<16;i++)s.ram=id4_set_ram(s.ram,i,(uint8_t)(i^u));
    unsigned upper=s.regs&65520;
    unsigned elapsed=0,writes=0,events=0;
    do {
        need(++elapsed<=8);
        uint8_t pc=s.pc,code=rom[pc];
        if(code==op&&!writes){
            unsigned a=id4_get_reg(s,(op>>2)&3),b=id4_get_reg(s,op&3);
            if(op>=176&&op<=207){
                a=id4_get_reg(s,0);
                b=id4_get_ram(s,op&15);
            }
            need(s.flags==t/16);
            coverage[a][b]|=1u<<s.flags;
        }
        s=id4_step(s,code);
        wraps+=abs((int)s.pc-pc)>128;
        if(code==op){
            writes++;
            s.ram=id4_set_ram(s.ram,(op+1)%16,s.pc);
            s.ram=id4_set_ram(s.ram,(op+2)%16,s.pc>>4);
        }
        if(s.pc==(entry+1)%256&&(s.flags&3)==(u&3))events++;
    }while(s.pc!=entry);
    need(writes>0&&(s.regs&65520)==upper&&matches(r,s,elapsed,writes,events,entry));
    if(!t&&!u)for(unsigned j=0;j<128;j++){
        Reply bad=r;
        bad.byte[j/8]^=1u<<(j%8);
        need(!matches(bad,s,elapsed,writes,events,entry));
        damaged++;
    }
    clocks+=elapsed;
}

int main(void) {
    unsigned pairs=0;
    for(op=0;op<256;op++){
        memset(coverage,0,sizeof coverage);
        for(u=0;u<16;u++){
            uint8_t rom[256];
            Reply answers[256];
            need(fread(rom,1,sizeof rom,stdin)==sizeof rom);
            need(fread(answers,sizeof(Reply),256,stdin)==256);
            for(t=0;t<256;t++)check(rom,answers[t]);
        }
        unsigned k=op>>4;
        if((k>=1&&k<=8)||k==10||k==11||k==12){
            bool alias=k<11&&((op>>2)&3)==(op&3);
            for(unsigned a=0;a<16;a++)for(unsigned b=0;b<16;b++)if(!alias||a==b){
                need(coverage[a][b]==65535);
                pairs++;
            }
        }
    }
    need(getchar()==EOF&&!ferror(stdin)&&wraps>0);
    printf("opcodes=%u traces=%u returns=%u operand_pairs=%u wraps=%u ticks=%u damaged=%u\n",
           op,op*16,op*4096,pairs,wraps,clocks,damaged);
    return 0;
}
