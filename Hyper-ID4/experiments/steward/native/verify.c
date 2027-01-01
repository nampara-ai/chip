#include "id4_state.h"
#include <inttypes.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>

enum { words=34, states=32, depth=512, channels=64 };
typedef struct { uint32_t w[words]; } Integer;
typedef struct { unsigned op,n,predicate[16][3]; } Watch;
typedef struct {
    uint64_t mask;
    unsigned mode,digit,field,index;
    int scale,bias;
} Wire;
typedef struct {
    Id4State s;
    unsigned elapsed,rounds,partial,counts[channels];
    uint64_t hit;
} Row;
typedef struct { Row row[depth]; unsigned begin,end; } History;

static History history[states];
static Watch watch[64];
static Wire wire[channels];
static unsigned width,nstates;
static uint8_t rom[256];
static uint64_t opmask[256],publish,steps;
static unsigned board,plan,query;
static unsigned records,replies,paths,partials,stops,large,full,by_round,wide,profiles;

static void need(bool ok) {
    if(!ok) {
        fprintf(stderr,"mismatch %u %u %u\n",board,plan,query);
        exit(1);
    }
}

static Integer multiply(Integer n,uint32_t factor,uint32_t bias) {
    uint64_t carry=bias;
    for(unsigned i=0;i<words;i++) {
        uint64_t product=(uint64_t)n.w[i]*factor+carry;
        n.w[i]=(uint32_t)product;
        carry=product>>32;
    }
    need(!carry);
    return n;
}

static Integer number(void) {
    char digits[330];
    need(scanf("%329s",digits)==1);
    int sep=getchar();
    need(sep==' '||sep=='\n'||sep==EOF);
    Integer n={{0}};
    for(size_t pos=0;digits[pos];) {
        uint32_t scale=1,bias=0;
        while(digits[pos]&&scale<1000000000) {
            int v=digits[pos++]-'0';
            need(v>=0&&v<10);
            scale*=10;
            bias=bias*10+(uint32_t)v;
        }
        n=multiply(n,scale,bias);
    }
    return n;
}

static unsigned small(Integer n) {
    for(unsigned i=1;i<words;i++)if(n.w[i])return UINT_MAX;
    return n.w[0];
}

static unsigned read_value(unsigned max) {
    Integer n=number();
    for(unsigned i=1;i<words;i++)need(!n.w[i]);
    need(n.w[0]<=max);
    return n.w[0];
}

static uint64_t mask(void) {
    Integer n=number();
    for(unsigned i=2;i<words;i++)need(!n.w[i]);
    return ((uint64_t)n.w[1]<<32)|n.w[0];
}

static unsigned reduce(Integer *n,uint32_t offset,uint32_t period) {
    need(period);
    for(unsigned i=0;offset;i++) {
        need(i<words);
        uint32_t old=n->w[i];
        n->w[i]=old-offset;
        offset=old<offset;
    }
    uint64_t r=0;
    for(unsigned i=words;i>0;i--) {
        uint64_t part=(r<<32)|n->w[i-1];
        n->w[i-1]=(uint32_t)(part/period);
        r=part%period;
    }
    return (unsigned)r;
}

static void compare(Integer laps,unsigned gain,unsigned base) {
    Integer result=multiply(laps,gain,base),wanted=number();
    for(unsigned i=0;i<words;i++)need(result.w[i]==wanted.w[i]);
}

static void arithmetic(void) {
    unsigned n=read_value(10000);
    for(query=0;query<n;query++) {
        Integer t=number();
        unsigned offset=read_value(UINT32_MAX);
        unsigned period=read_value(UINT32_MAX);
        unsigned factor=read_value(UINT32_MAX);
        unsigned bias=read_value(UINT32_MAX);
        need(reduce(&t,offset,period)==read_value(UINT32_MAX));
        compare(t,factor,bias);
    }
}

static Id4State state(void) {
    Id4State s;
    s.pc=(uint8_t)read_value(255);
    s.regs=(uint16_t)read_value(65535);
    s.flags=(uint8_t)read_value(15);
    s.ram=mask();
    return s;
}

static void setup(void) {
    width=read_value(channels);
    nstates=read_value(states);
    publish=mask();
    need(width&&nstates);
    memset(opmask,0,sizeof opmask);
    for(unsigned i=0;i<256;i++)rom[i]=(uint8_t)read_value(255);
    for(unsigned i=0;i<64;i++) {
        Watch *w=&watch[i];
        w->op=read_value(255);
        w->n=read_value(16);
        for(unsigned j=0;j<w->n;j++)
            for(unsigned k=0;k<3;k++)w->predicate[j][k]=read_value(15);
        opmask[w->op]|=UINT64_C(1)<<i;
    }
    for(unsigned i=0;i<width;i++) {
        Wire *w=&wire[i];
        w->mask=mask();
        w->mode=read_value(2);
        w->digit=read_value(15);
        w->field=read_value(3);
        w->index=read_value((unsigned[]){15,3,1,0}[w->field]);
        w->scale=(int)read_value(255)-128;
        w->bias=(int)read_value(255)-128;
    }
}

static uint64_t deliver(Id4State *s,unsigned op,unsigned counts[channels]) {
    uint64_t bits=opmask[op];
    if(!bits)return 0;
    for(uint64_t m=bits;m;m&=m-1) {
        unsigned j=(unsigned)__builtin_ctzll(m);
        for(unsigned i=0;i<watch[j].n;i++) {
            unsigned *p=watch[j].predicate[i];
            if((id4_get_ram(*s,(int)p[0])&p[1])!=p[2])bits&=~(UINT64_C(1)<<j);
        }
    }
    unsigned delta[16]={0},flip[16]={0},touched=0;
    uint64_t ram=s->ram;
    for(unsigned i=0;i<width;i++) {
        Wire w=wire[i];
        if(!(w.mask&bits))continue;
        unsigned d=w.digit;
        touched|=1u<<d;
        counts[i]++;
        int sample=w.field==0?id4_get_ram(*s,(int)w.index):
                   w.field==1?id4_get_reg(*s,(int)w.index):
                   w.field==2?((s->pc>>(4*w.index))&15):s->flags;
        unsigned v=(unsigned)(sample*w.scale+w.bias)&15u;
        if(w.mode==0)ram=id4_set_ram(ram,(int)d,(uint8_t)v);
        if(w.mode==1)flip[d]^=v;
        if(w.mode==2)delta[d]+=v;
    }
    for(;touched;touched&=touched-1) {
        unsigned d=(unsigned)__builtin_ctz(touched);
        unsigned v=(unsigned)(ram>>(4*d))&15u;
        ram=id4_set_ram(ram,(int)d,(uint8_t)(((v^flip[d])+delta[d])&15u));
    }
    s->ram=ram;
    return bits&publish;
}

static void tick(Row *r,unsigned pc) {
    steps++;
    unsigned op=rom[r->s.pc];
    r->s=id4_step(r->s,(uint8_t)op);
    r->hit=deliver(&r->s,op,r->counts);
    r->elapsed++;
    need(++r->partial<=256);
    if(r->s.pc==pc) {
        r->partial=0;
        r->rounds++;
    }
}

static void walk(History *h) {
    Row r={.s=state()};
    unsigned pc=r.s.pc;
    h->row[0]=r;
    h->begin=0;
    for(unsigned i=1;i<depth;i++) {
        do tick(&r,pc);while(!r.hit&&r.partial);
        h->row[i]=r;
        h->end=i;
        if(r.hit)return;
        for(unsigned j=0;j<i;j++)if(id4_state_eq(h->row[j].s,r.s)) {
            h->begin=j;
            return;
        }
    }
    need(false);
}

static unsigned position(const Row *r,bool round) {
    return round?r->rounds:r->elapsed;
}

static void reply(void) {
    History *h=&history[read_value(nstates-1)];
    unsigned method=read_value(3);
    bool round=method&1;
    Integer target=number(),laps={{0}};
    unsigned u=small(target);
    const Row *a=&h->row[h->begin],*b=&h->row[h->end];
    unsigned first=position(a,round),last=position(b,round);
    Row r=h->row[0];
    if(u<=(round?24u:512u)) {
        while(!r.hit&&position(&r,round)<u)tick(&r,h->row[0].s.pc);
        full++;
    } else {
        if(!b->hit&&u>=first) {
            laps=target;
            u=first+reduce(&laps,first,last-first);
        }
        unsigned k=0;
        while(k<h->end) {
            const Row *next=&h->row[k+1];
            if(position(next,round)+(round&&next->partial)>u)break;
            k++;
        }
        r=h->row[k];
        if(!round)while(!r.hit&&r.elapsed<u)tick(&r,h->row[0].s.pc);
    }
    need(id4_state_eq(r.s,state())&&r.hit==mask());
    compare(laps,b->elapsed-a->elapsed,r.elapsed);
    compare(laps,b->rounds-a->rounds,r.rounds);
    need(r.partial==read_value(256));
    for(unsigned j=0;j<width;j++)compare(laps,b->counts[j]-a->counts[j],r.counts[j]);
    for(unsigned j=2;j<words;j++)if(target.w[j]){large++;break;}
    replies++;
    wide+=method>=2;
    by_round+=round;
    partials+=r.partial!=0;
    stops+=r.hit!=0;
}

int main(int argc,char **argv) {
    if(argc==2&&strcmp(argv[1],"arithmetic")==0)arithmetic();
    else {
        need(argc==1);
        records=read_value(256);
        need(records);
        for(board=0;board<records;board++) {
            plan=query=0;
            setup();
            for(unsigned i=0;i<nstates;i++)walk(&history[i]);
            paths+=nstates;
            unsigned plans=read_value(64);
            need(plans);
            for(plan=0;plan<plans;plan++) {
                query=0;
                unsigned count=read_value(8192);
                need(count);
                for(query=0;query<count;query++)reply();
                profiles++;
            }
        }
        printf("boards=%u paths=%u plans=%u replies=%u clocks=%u returns=%u wide=%u over64=%u direct=%u public=%u partial=%u ticks=%" PRIu64 "\n",
               records,paths,profiles,replies,replies-by_round,by_round,wide,large,full,stops,partials,steps);
    }
    char extra;
    need(scanf(" %c",&extra)==EOF&&!ferror(stdin));
    return 0;
}
