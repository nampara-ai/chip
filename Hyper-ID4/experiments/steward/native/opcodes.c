#include "id4_state.h"
#include <stdio.h>
#include <stdlib.h>

static void emit(Id4State s) {
    uint8_t v[12]={s.pc,s.flags,(uint8_t)s.regs,(uint8_t)(s.regs>>8)};
    for(unsigned i=0;i<8;i++)v[4+i]=(uint8_t)(s.ram>>(8*i));
    if(fwrite(v,sizeof v,1,stdout)!=1)exit(1);
}

int main(void) {
    for(unsigned op=0;op<256;op++) {
        unsigned group=op>>4;
        int d=(int)((op>>2)&3),src=(int)(op&3);
        for(unsigned flags=0;flags<16;flags++) {
            for(unsigned pc=0;pc<256;pc++) {
                uint8_t a=(uint8_t)(pc>>4),b=(uint8_t)(pc&15);
                Id4State s={.pc=(uint8_t)pc,.flags=(uint8_t)flags};
                for(int i=0;i<4;i++)s.regs=id4_set_reg(s.regs,i,(uint8_t)(i+flags));
                for(int i=0;i<16;i++)s.ram=id4_set_ram(s.ram,i,(uint8_t)(i+pc+flags));
                s.regs=id4_set_reg(s.regs,d,a);
                if(src!=d)s.regs=id4_set_reg(s.regs,src,b);
                if(group==11||group==12) {
                    s.regs=id4_set_reg(s.regs,0,a);
                    s.ram=id4_set_ram(s.ram,(int)(op&15),b);
                }
                emit(s);
                emit(id4_step(s,(uint8_t)op));
            }
        }
    }
    return fflush(stdout)!=0;
}
