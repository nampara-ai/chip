#include "id4_state.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    unsigned om,ov,pm,pv,rm,rv,fm,fv,n;
    unsigned cond[256][3];
} Watch;

typedef struct {
    uint64_t trigger;
    unsigned mode,digit,field,index;
    int scale,bias;
} Wire;

static Watch watch[64];
static Wire wire[512];
static unsigned char rom[256];
static unsigned nw,nl;
static uint64_t pub,active[256];
static unsigned board,pair,query;
static uint64_t scalars;

static void require(int ok) {
    if (!ok) {
        fprintf(stderr,"mismatch %u %u %u\n",board,pair,query);
        exit(1);
    }
}

static unsigned readu(void) {
    unsigned x;
    require(scanf("%u",&x)==1);
    return x;
}

static uint64_t read64(void) {
    uint64_t x;
    require(scanf("%" SCNu64,&x)==1);
    return x;
}

static uint64_t ram(void) {
    uint64_t x;
    require(scanf("%" SCNx64,&x)==1);
    return x;
}

static Id4State next_state(void) {
    Id4State s;
    unsigned pc=readu(),regs=readu(),flags=readu();
    require(pc<256&&regs<65536&&flags<16);
    s.pc=(uint8_t)pc;
    s.regs=(uint16_t)regs;
    s.flags=(uint8_t)flags;
    s.ram=ram();
    return s;
}

static unsigned setup(void) {
    nw=readu();
    nl=readu();
    require(nw<=64&&nl<=512);
    pub=read64();
    unsigned configs=readu();
    for(unsigned i=0;i<256;i++)rom[i]=(unsigned char)readu();
    for(unsigned i=0;i<nw;i++){
        Watch *w=&watch[i];
        require(scanf("%u%u%u%u%u%u%u%u%u",&w->om,&w->ov,&w->pm,&w->pv,&w->rm,&w->rv,&w->fm,&w->fv,&w->n)==9);
        require(w->n<=256);
        for(unsigned j=0;j<w->n;j++){
            for(unsigned k=0;k<3;k++)w->cond[j][k]=readu();
            require(w->cond[j][0]<16);
        }
    }
    for(unsigned i=0;i<256;i++){
        active[i]=0;
        for(unsigned j=0;j<nw;j++)if(!((watch[j].ov^i)&watch[j].om))active[i]|=UINT64_C(1)<<j;
    }
    for(unsigned i=0;i<nl;i++){
        Wire *w=&wire[i];
        w->trigger=read64();
        require(scanf("%u%u%u%u%d%d",&w->mode,&w->digit,&w->field,&w->index,&w->scale,&w->bias)==6);
        require(w->mode<3&&w->digit<16&&w->field<4&&w->index<(w->field==0?16:w->field==1?4:2));
        require(w->scale>=-128&&w->scale<=127&&w->bias>=-128&&w->bias<=127);
    }
    return configs;
}

static uint64_t tick(Id4State *s,unsigned *counts) {
    scalars++;
    unsigned op=rom[s->pc];
    *s=id4_step(*s,(uint8_t)op);
    uint64_t bits=0;
    for(uint64_t test=active[op];test;test&=test-1){
        const unsigned j=(unsigned)__builtin_ctzll(test);
        Watch *w=&watch[j];
        if(((s->pc^w->pv)&w->pm)||((s->regs^w->rv)&w->rm)||((s->flags^w->fv)&w->fm))continue;
        bool ok=true;
        for(unsigned k=0;k<w->n;k++){
            const unsigned *p=w->cond[k];
            if((id4_get_ram(*s,(int)p[0])^p[2])&p[1])ok=false;
        }
        if(ok)bits|=UINT64_C(1)<<j;
    }
    if(!bits)return 0;
    Id4State before=*s;
    for(unsigned mode=0;mode<3;mode++)for(unsigned j=0;j<nl;j++){
        Wire *w=&wire[j];
        if(w->mode!=mode||!(bits&w->trigger))continue;
        counts[j]++;
        int x=w->field==0?id4_get_ram(before,(int)w->index):w->field==1?id4_get_reg(before,(int)w->index):
              w->field==2?(before.pc>>(w->index*4))&15:before.flags;
        unsigned y=(unsigned)(x*w->scale+w->bias)&15;
        unsigned v=id4_get_ram(*s,(int)w->digit);
        unsigned z=mode==0?y:mode==1?v^y:v+y;
        s->ram=id4_set_ram(s->ram,(int)w->digit,(uint8_t)(z&15));
    }
    return bits&pub;
}

enum { limbs=40, radix=1000000000, capacity=1024 };

typedef struct { unsigned w[limbs]; } Big;
typedef struct {
    Id4State s;
    unsigned ticks,rounds,partial,counts[512];
    uint64_t hit;
} Record;
typedef struct {
    Record row[capacity];
    unsigned event[capacity],events,start,end;
} Path;
static Path path[2];
static unsigned replies,huge,links,isolated,interior,shared,publications,partial,events;

static void letter(char c) {
    char x;
    require(scanf(" %c",&x)==1&&x==c);
}

static Big scaled(Big a,unsigned factor,unsigned bias) {
    require(factor<radix&&bias<radix);
    uint64_t carry=bias;
    for(unsigned i=0;i<limbs;i++){
        uint64_t v=(uint64_t)a.w[i]*factor+carry;
        a.w[i]=(unsigned)(v%radix);
        carry=v/radix;
    }
    require(carry==0);
    return a;
}

static Big number(void) {
    char text[361];
    require(scanf("%360s",text)==1);
    int term=getchar();
    require(term==' '||term=='\n'||term==EOF);
    Big a={{0}};
    size_t n=strlen(text);
    for(size_t j=0;n;j++){
        size_t start=n>9?n-9:0;
        for(size_t i=start;i<n;i++){
            require(text[i]>='0'&&text[i]<='9');
            a.w[j]=10*a.w[j]+(unsigned)(text[i]-'0');
        }
        n=start;
    }
    return a;
}

static unsigned small(Big a) {
    for(unsigned i=1;i<limbs;i++)if(a.w[i])return radix;
    return a.w[0];
}

static unsigned divide(Big *a,unsigned offset,unsigned period) {
    require(period&&period<radix&&offset<radix);
    for(unsigned i=0;offset;i++){
        require(i<limbs);
        const unsigned v=a->w[i];
        a->w[i]=(radix+v-offset)%radix;
        offset=(unsigned)(v<offset);
    }
    uint64_t carry=0;
    for(unsigned i=limbs;i>0;i--){
        const uint64_t x=carry*radix+a->w[i-1];
        a->w[i-1]=(unsigned)(x/period);
        carry=x%period;
    }
    return (unsigned)carry;
}

static void check(Big q,unsigned value,unsigned origin,unsigned end) {
    require(end>=origin);
    Big a=scaled(q,end-origin,value),b=number();
    for(unsigned j=0;j<limbs;j++)require(a.w[j]==b.w[j]);
}

static void walk(Path *p) {
    Record r={.s=next_state()};
    const unsigned pc=r.s.pc;
    p->events=1;
    p->start=0;
    p->event[0]=0;
    p->row[0]=r;
    for(unsigned i=1;i<capacity;i++){
        bool terminal=false;
        do{
            terminal|=rom[r.s.pc]==watch[63].ov;
            r.hit=tick(&r.s,r.counts);
            r.ticks++;
            require(++r.partial<=256);
            if(r.s.pc==pc){r.rounds++;r.partial=0;}
        }while(r.partial&&!r.hit);
        p->row[i]=r;
        p->end=i;
        if(r.hit){require(pub&&r.hit==pub&&terminal&&r.partial);events++;return;}
        if(terminal){
            events++;
            for(unsigned j=0;j<p->events;j++){
                unsigned k=p->event[j];
                if(id4_state_eq(p->row[k].s,r.s)){
                    require(!pub);
                    p->start=k;
                    return;
                }
            }
            p->event[p->events++]=i;
        }
    }
    require(0);
}

static void prefix(const Record *r) {
    require(readu()==r->ticks&&readu()==r->rounds);
    for(unsigned i=0;i<nl;i++)require(readu()==r->counts[i]);
}

static unsigned coordinate(const Record *r,unsigned round) {
    return round?r->rounds:r->ticks;
}

static void reply(unsigned cut,unsigned n) {
    letter('Q');
    unsigned side=readu(),round=readu();
    require(side<=1&&round<=1);
    Path *p=&path[side];
    Big t=number(),laps={{0}};
    unsigned u=small(t);
    for(unsigned j=2;j<limbs;j++)if(t.w[j]){huge++;break;}
    bool use=side&&cut<capacity&&u>coordinate(&p->row[p->event[cut]],round);
    const Record *a=&p->row[p->start],*b=&p->row[p->end];
    const unsigned low=coordinate(a,round),high=coordinate(b,round);
    if(!pub&&u>=low){
        laps=t;
        u=low+divide(&laps,low,high-low);
    }
    unsigned i=0;
    while(i<p->end&&coordinate(&p->row[i+1],round)+(round&&p->row[i+1].partial)<=u)i++;
    Record r=p->row[i];
    if(!round)while(r.ticks<u&&!r.hit){
        r.hit=tick(&r.s,r.counts);
        r.ticks++;
        r.partial++;
        require(r.s.pc!=p->row[0].s.pc);
    }
    Id4State wanted=next_state();
    require(id4_state_eq(wanted,r.s)&&read64()==r.hit);
    check(laps,r.ticks,a->ticks,b->ticks);
    check(laps,r.rounds,a->rounds,b->rounds);
    require(readu()==r.partial);
    for(unsigned j=0;j<nl;j++)check(laps,r.counts[j],a->counts[j],b->counts[j]);
    const unsigned extensions=query>1?0:side&&cut<capacity?cut:p->events;
    require(readu()==extensions);
    require(readu()==(query==1&&cut<capacity));
    require(readu()==use);
    require(readu()==(query>=n-2));
    shared+=use;
    partial+=r.partial!=0;
    publications+=r.hit!=0;
    replies++;
}

static void verify(void) {
    query=0;
    letter('P');
    walk(&path[0]);
    walk(&path[1]);
    unsigned n=readu(),joined=readu();
    require(n>=2&&n<100);
    unsigned cut=capacity;
    for(unsigned i=0;i<path[1].events&&cut==capacity;i++){
        const Record *s=&path[1].row[path[1].event[i]];
        for(unsigned j=0;j<path[0].events;j++){
            const Record *d=&path[0].row[path[0].event[j]];
            if(id4_state_eq(s->s,d->s)){
                require(joined==1);
                letter('J');
                require(id4_state_eq(next_state(),s->s));
                prefix(s);
                prefix(d);
                cut=i;
                links++;
                interior+=i==0;
                break;
            }
        }
    }
    if(cut==capacity){require(!joined);isolated++;}
    for(query=0;query<n;query++)reply(cut,n);
}

int main(int argc,char **argv) {
    if(argc==2&&strcmp(argv[1],"arithmetic")==0){
        unsigned n=readu();
        for(query=0;query<n;query++){
            Big v=number();
            unsigned offset=readu(),period=readu(),factor=readu(),bias=readu(),r=readu();
            require(divide(&v,offset,period)==r);
            check(v,bias,0,factor);
        }
        char end;
        require(scanf(" %c",&end)==EOF&&!ferror(stdin));
        return 0;
    }
    require(argc==1&&readu()==64);
    for(board=0;board<64;board++){
        require(setup()==8);
        require(nw==64&&watch[63].om==255&&(watch[63].ov>>4)==12);
        require(pub==((board%2)?((UINT64_C(1)<<63)|(1u<<14)):0));
        for(pair=0;pair<8;pair++)verify();
    }
    char extra;
    require(scanf(" %c",&extra)==EOF&&!ferror(stdin));
    require(links==448&&isolated==64&&interior==64);
    printf("roms=32 modes=64 pairs=512 joins=%u isolated=%u interior=%u events=%u replies=%u large=%u shared=%u public=%u partial=%u ticks=%" PRIu64 "\n",
        links,isolated,interior,events,replies,huge,shared,publications,partial,scalars);
    return 0;
}
