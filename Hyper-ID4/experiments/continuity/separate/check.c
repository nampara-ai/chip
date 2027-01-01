#include <inttypes.h>
#include <stdlib.h>
#include <stdio.h>
#include "id4_state.h"

static void require(int ok){
    if(!ok)exit(EXIT_FAILURE);
}

static unsigned loads;

static unsigned until(const Id4Rom *rom,Id4State *s,unsigned target){
    unsigned count=0;
    do{
        require(s->pc!=20&&count<32);
        if((rom->bytes[s->pc]&0xf1)==0xb1)loads++;
        *s=id4_step_rom(*s,rom);
        count++;
    }while(s->pc!=target);
    return count;
}

static Id4State canary(unsigned pc,unsigned flags){
    Id4State s=id4_state_zero();
    s.ram=UINT64_C(0x123456789abcdef0)^(UINT64_C(0x1111111111111111)*flags);
    s.regs=0xab18;
    s.pc=(uint8_t)pc;
    s.flags=(uint8_t)flags;
    return s;
}

static uint64_t byte(uint64_t ram,unsigned shift,unsigned v){
    return (ram&~(UINT64_C(255)<<shift))|((uint64_t)v<<shift);
}

int main(int argc,char **argv){
    require(argc>=2&&argc<=9);
    unsigned depth=(unsigned)argc-1;
    uint8_t bytes[257];
    size_t len=fread(bytes,1,sizeof(bytes),stdin);
    require(len==3+19*depth);
    Id4Rom rom;
    id4_rom_init(&rom,bytes,len);
    Id4State init=id4_state_zero();
    unsigned boot=until(&rom,&init,2);
    require(boot==2&&init.regs==17&&init.ram==0&&init.flags==0);
    uint64_t child=0;
    unsigned tests=0;
    uint64_t records[8][5]={{0}};
    for(unsigned k=depth;k>0;k--){
        unsigned n=(unsigned)strtoul(argv[k],NULL,10),i=k-1;
        unsigned base=2+19*i,shift=8*(depth-k);
        require(n<256);
        unsigned costs[256]={0},high[256]={0},enter=0;
        for(unsigned f=0;f<16;f++){
            Id4State s=canary(base,f);
            uint64_t expected=byte(s.ram,shift,n);
            enter=until(&rom,&s,base+6);
            require(enter==5&&s.ram==expected&&s.regs==(0xab10|(n>>4))&&s.flags==f);
            for(unsigned old=0;old<256;old++){
                s=canary(base+6,f);
                s.ram=byte(s.ram,shift,old);
                expected=byte(s.ram,shift,(old-1)&255);
                unsigned target=old?(k==depth?base+6:base+19):(i?base-13:20);
                loads=0;
                unsigned ticks=until(&rom,&s,target);
                unsigned v=old&15?old&15:old>>4,r=(v-1)&15;
                unsigned flags=(old?2:0)|(r?0:1)|(r&8?4:0)|(v==8?8:0);
                require(s.ram==expected&&s.regs==(0xab10|r)&&s.flags==flags);
                if(!old&&!i)require(id4_state_eq(s,id4_step_rom(s,&rom)));
                if(f)require(costs[old]==ticks);
                costs[old]=ticks;
                require(loads==(old%16==0));
                high[old]=loads;
                tests++;
            }
        }
        child=enter+n*child;
        for(unsigned j=k;j<depth;j++)for(unsigned m=0;m<5;m++)records[j][m]*=n;
        records[i][0]++;
        for(unsigned v=0;v<=n;v++){
            child+=costs[v];
            records[i][1]++;
            records[i][2]+=v>0;
            records[i][3]+=v==0;
            records[i][4]+=high[v];
        }
    }
    uint64_t total=boot+child;
    unsigned stepped=0;
    if(total<=1000000){
        Id4State s=id4_state_zero();
        while(s.pc!=20){
            require(stepped<total);
            s=id4_step_rom(s,&rom);
            stepped++;
        }
        require(stepped==total);
    }
    printf("%" PRIu64 " %u %u\n",total,tests,stepped);
    for(unsigned j=0;j<depth;j++)for(unsigned m=0;m<5;m++)printf("%" PRIu64 "%c",records[j][m],m==4?'\n':' ');
    return 0;
}
