#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

enum { RIPPLE, CLASSIFY, SCAN, STREAMS, BLOCK=5039 };
#define PERIOD UINT32_MAX
#define NODES (PERIOD/BLOCK+2u)

typedef struct {
    uint64_t price[STREAMS];
    uint32_t word, phase;
} Mark;

typedef struct {
    uint64_t ram;
    uint16_t regs;
    uint8_t pc, flags;
} Machine;

typedef struct {
    Machine end;
    uint64_t rounds, debit;
} Return;

static Mark index37[NODES];
static uint32_t witnesses[4];

static uint32_t reverse(uint32_t word) {
    return word&1 ? ((word^0x00400007u)>>1)|0x80000000u : word>>1;
}

static unsigned ripple(uint32_t y) {
    return 73u+(unsigned)__builtin_popcount(y&0x11111110u);
}

static unsigned classify(uint32_t y) {
    return 66+((y&1)?2-(y>>1&1):0);
}

static unsigned scan(uint32_t y) {
    static const uint8_t ticks[]={71,75,79,79,83,83,83,83,87,87,87,87,87,87,87,87};
    return ticks[y&15];
}

static unsigned cost(unsigned which,uint32_t y) {
    return which==SCAN?scan(y):which==RIPPLE?ripple(y):classify(y);
}

static int complete(void) {
    Mark m=index37[NODES-1];
    if(m.phase!=PERIOD || m.word!=2 || m.price[RIPPLE]!=328564998071ULL ||
       m.price[CLASSIFY]!=286689066942ULL || m.price[SCAN]!=357556027321ULL)return 0;
    for(unsigned i=0;i<NODES-1;i++){
        Mark a=index37[i],b=index37[i+1];
        if(!a.word || a.phase!=i*BLOCK || b.phase<=a.phase)return 0;
        uint64_t steps=b.phase-a.phase;
        for(int k=0;k<STREAMS;k++)
            if(b.price[k]<a.price[k]+66*steps || b.price[k]>a.price[k]+87*steps)return 0;
    }
    for(int k=0;k<4;k++)if(!witnesses[k])return 0;
    return 1;
}

int make_marks(const char *path) {
    Mark m={{0},2,0};
    unsigned index=0;
    for(uint32_t n=0;n<PERIOD;n++){
        if(n%BLOCK==0)index37[index++]=m;
        uint32_t y=m.word;
        if(!y || (y==2 && n))return 0;
        if(y==0xffc00002u)witnesses[0]=n;
        if(y==0x010ac7b5u)witnesses[1]=n;
        if(y==0xffc00003u)witnesses[2]=n;
        if(y==8)witnesses[3]=n;
        m.price[RIPPLE]+=ripple(y);
        m.price[CLASSIFY]+=classify(y);
        m.price[SCAN]+=scan(y);
        m.word=reverse(y);
        ++m.phase;
    }
    if(index!=NODES-1)return 0;
    index37[index]=m;
    if(!complete())return 0;
    FILE *out=fopen(path,"wb");
    if(!out)return 0;
    int ok=fwrite(index37,sizeof index37,1,out)==1 && fwrite(witnesses,sizeof witnesses,1,out)==1;
    return fclose(out)==0 && ok;
}

int read_marks(const char *path) {
    FILE *in=fopen(path,"rb");
    if(!in)return 0;
    int ok=fread(index37,sizeof index37,1,in)==1 && fread(witnesses,sizeof witnesses,1,in)==1 &&
           fgetc(in)==EOF && !ferror(in);
    return fclose(in)==0 && ok && complete();
}

static Mark at(unsigned k,uint32_t t) {
    Mark m=index37[t/BLOCK];
    while(m.phase<t){
        m.price[k]+=cost(k,m.word);
        m.word=reverse(m.word);
        ++m.phase;
    }
    return m;
}

uint32_t word_ref(uint32_t t) {
    return t==PERIOD?0:at(0,t).word;
}

uint32_t witness_ref(unsigned i) {
    return i<4?witnesses[i]:PERIOD;
}

static Mark locate(unsigned k,uint64_t target) {
    unsigned low=0,high=NODES-1;
    while(high>low+1){
        unsigned mid=(high+low)/2;
        if(index37[mid].price[k]<target)low=mid;
        else high=mid;
    }
    Mark m=index37[low];
    while(m.price[k]<target){
        m.price[k]+=cost(k,m.word);
        m.word=reverse(m.word);
        ++m.phase;
    }
    return m;
}

__extension__ typedef unsigned __int128 Wide37;

uint64_t charge_ref(unsigned k,uint32_t t,uint64_t r) {
    if(k>=STREAMS)return UINT64_MAX;
    if(t==PERIOD)return r>UINT64_MAX/cost(k,0)?UINT64_MAX:r*cost(k,0);
    uint64_t lap=index37[NODES-1].price[k],rem=r%PERIOD;
    uint32_t u=(uint32_t)((t+(uint64_t)PERIOD-rem)%PERIOD);
    Wide37 price=(Wide37)(r/PERIOD)*lap+at(k,t).price[k]+(rem>t?lap:0)-at(k,u).price[k];
    return price>UINT64_MAX?UINT64_MAX:(uint64_t)price;
}

static uint64_t put(uint64_t a,unsigned pos,uint64_t digit) {
    return (a&~(UINT64_C(15)<<pos))|((digit&15)<<pos);
}

static Machine restore(unsigned k,Machine s,uint32_t y,uint64_t r) {
    if(!r)return s;
    unsigned a=y&15,carry=a&1,overflow=s.flags&8;
    s.ram=(s.ram&UINT64_C(0xffffffff00000000))|y;
    uint64_t remaining=y?r:1;
    if(k==SCAN){
        s.ram=put(s.ram,32,__builtin_popcount(a));
        while(remaining-- && overflow){
            if(y&15)overflow=0;
            y=reverse(y);
        }
        s.regs=0x4714;
        s.flags=1+overflow;
        return s;
    }
    if(k==CLASSIFY){
        carry=(a&3)==3;
        a>>=(a&1)?2:1;
        unsigned seen=0;
        while(remaining-- && seen!=7){
            unsigned slot=(y&1)?1+(y>>1&1):0;
            if(!(seen&(1u<<slot))){
                s.ram=put(s.ram,32+4*slot,(y&15)>>(slot?2:1));
                seen|=1u<<slot;
            }
            y=reverse(y);
        }
    }else{
        unsigned unseen=0xfe;
        while(remaining-- && unseen){
            y=reverse(y);
            for(unsigned i=1;i<8;i++){
                uint32_t z=y>>(4*i-1);
                if((unseen&(1u<<i)) && (z&1)){
                    s.ram=put(s.ram,32+4*i,z);
                    unseen^=1u<<i;
                }
            }
        }
    }
    s.regs=0x4710+a;
    s.flags=overflow+2*carry+4*(a>=8)+(a==0);
    return s;
}

static int interpret(Machine *state,const uint8_t *rom,uint64_t n) {
    Machine s=*state;
    while(n--){
        unsigned byte=rom[s.pc],code=byte>>4,i=byte&15,d=i/4;
        unsigned a=s.regs>>(4*d)&15,b=s.regs>>(4*(i%4))&15;
        unsigned delta=1;
        switch(code){
        case 1:{
            unsigned sum=a+b;
            int aa=(int)a-(a>=8?16:0),bb=(int)b-(b>=8?16:0);
            s.flags=2*(sum>=16)+8*(aa+bb>7 || aa+bb< -8);
            a=sum%16;
            break;
        }
        case 4:a|=b;break;
        case 5:a^=b;break;
        case 7:s.flags=(s.flags&8)+2*(a>=8);a=2*a%16;break;
        case 8:s.flags=(s.flags&8)+2*(a%2);a/=2;break;
        case 9:s.regs=put(s.regs,0,i);break;
        case 10:s.regs=put(s.regs,4*d,b);break;
        case 11:d=0;a=s.ram>>(4*i)&15;break;
        case 12:s.ram=put(s.ram,4*i,s.regs);break;
        case 13:case 14:case 15:
            if(code==15 || (s.flags&(1u<<(code-13))))delta=i<8?i:i+240;
            break;
        case 0:break;
        default:return 0;
        }
        if((code>0 && code<9) || code==11){
            s.regs=put(s.regs,d*4,a);
            s.flags=(s.flags&10)+(a==0)+4*(a>=8);
        }
        s.pc=(uint8_t)(s.pc+delta);
    }
    *state=s;
    return 1;
}

int step_ref(Machine *s,const uint8_t *rom,uint64_t n) {
    return interpret(s,rom,n);
}

int check_ref(unsigned k,uint32_t t,Machine *before,const uint8_t *rom,uint64_t n,Return *out) {
    if(k>=STREAMS)return 0;
    Machine s=*before;
    out->debit=out->rounds=0;
    if(!s.pc && !s.flags && !s.regs && !s.ram && !t){
        if(!interpret(&s,rom,n<9?n:9))return 0;
        if(n<=9){out->end=s;return 1;}
        n-=9;
    }
    if(s.pc!=9 || s.regs>>4!=0x471 || s.flags>15)return 0;
    uint64_t rounds,tail;
    uint32_t y;
    if(t==PERIOD){
        if((uint32_t)s.ram)return 0;
        rounds=n/cost(k,0);
        tail=n%cost(k,0);
        y=0;
    }else{
        Mark a=at(k,t);
        if(a.word!=(uint32_t)s.ram)return 0;
        uint64_t lap=index37[NODES-1].price[k];
        uint64_t residue=n%lap;
        unsigned across=residue>a.price[k];
        uint64_t target=a.price[k]+(across?lap:0)-residue;
        Mark b=locate(k,target);
        rounds=(n/lap)*PERIOD+t+(across?PERIOD:0)-b.phase;
        y=b.word;
        tail=b.price[k]-target;
        if(tail>=cost(k,((y<<1)^((y>>31)*0x00400007u))))return 0;
    }
    s=restore(k,s,y,rounds);
    if(!interpret(&s,rom,tail))return 0;
    out->rounds=rounds;
    out->debit=n-tail;
    out->end=s;
    return 1;
}
