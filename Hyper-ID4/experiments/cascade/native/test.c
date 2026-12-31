#define _POSIX_C_SOURCE 200809L
#include "cascade.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define CHECK(x) do{if(!(x)){fprintf(stderr,"line %d %s\n",__LINE__,#x);exit(1);}}while(0)

typedef struct {
    Id4State in;
    uint64_t budget;
    CnReply want;
} Sample;

static uint64_t now(void){
    struct timespec t;
    CHECK(!clock_gettime(CLOCK_MONOTONIC,&t));
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}
static uint64_t num(uint64_t limit){
    uint64_t x;
    CHECK(scanf("%" SCNu64,&x)==1&&x<=limit);
    return x;
}
static int8_t signed_byte(void){
    int x;
    CHECK(scanf("%d",&x)==1&&x>=-128&&x<=127);
    return (int8_t)x;
}
static Id4State state(void){
    Id4State s;
    s.pc=num(255);
    s.regs=num(65535);
    s.flags=num(15);
    s.ram=num(UINT64_MAX);
    return s;
}
static void read_plan(CnBoard *b,CnImage *im){
    im->entry=num(255);
    im->regs=num(65535);
    im->size=num(CN_DIGITS);
    b->nw=num(CN_LINKS);
    b->nl=num(CN_LINKS);
    b->publish=num(UINT64_MAX);
    for(unsigned j=0;j<256;j++)b->bytes[j]=num(255);
    for(unsigned i=0;i<b->nw;i++){
        b->mask[i]=num(255);
        b->op[i]=num(255);
    }
    for(unsigned i=0;i<b->nl;i++){
        CnLink *w=&b->link[i];
        w->source=num(255);
        w->target=num(255);
        w->mode=num(255);
        w->field=num(255);
        w->index=num(255);
        w->digit=num(255);
        w->scale=signed_byte();
        w->bias=signed_byte();
        w->trigger=num(UINT64_MAX);
    }
    for(unsigned j=0;j<im->size;j++){
        CnStage *s=im->stage+j;
        s->pc=num(255);
        s->digit=num(15);
        for(unsigned i=0;i<CN_VALUES;i++){
            CnRow *r=s->row+i;
            r->next=num(15);
            r->more=num(1);
            r->cost=num(256);
            r->reg=num(15);
            r->flags=num(15);
            for(unsigned k=0;k<b->nl;k++)r->counts[k]=num(256);
        }
    }
}
static void load(const CnBoard *b,Sample *s){
    s->in=state();
    s->budget=num(UINT64_C(1)<<48);
    CnReply *r=&s->want;
    r->elapsed=num(UINT64_C(1)<<48);
    r->rounds=num(UINT64_C(1)<<48);
    r->partial=num(255);
    r->state=state();
    for(unsigned j=0;j<b->nl;j++)r->counts[j]=num(r->elapsed);
}
static bool matches(const CnReply *a,const CnReply *b){
    return a->elapsed==b->elapsed&&a->rounds==b->rounds&&a->partial==b->partial&&
        id4_state_eq(a->state,b->state)&&!memcmp(a->counts,b->counts,sizeof a->counts);
}
typedef struct {
    uint8_t length[CN_DIGITS],index[CN_DIGITS][CN_LINKS];
} Delivery;
static Delivery decode(const CnBoard *b){
    Delivery d={0};
    for(unsigned k=0;k<CN_DIGITS;k++){
        uint64_t hits=0;
        for(unsigned j=0;j<b->nw;j++)if(((0xc0|k)&b->mask[j])==b->op[j])hits|=UINT64_C(1)<<j;
        for(unsigned i=0;i<b->nl;i++)if(hits&b->link[i].trigger)d.index[k][d.length[k]++]=i;
    }
    return d;
}
static void scalar(const CnBoard *b,const Delivery *d,Id4State s,uint64_t n,bool rounds,CnReply *q){
    *q=(CnReply){0};
    uint8_t entry=s.pc;
    uint64_t boundary=0;
    while((rounds?q->rounds:q->elapsed)<n){
        uint8_t op=b->bytes[s.pc];
        s=id4_step(s,op);
        if((op>>4)==12){
            unsigned k=op&15;
            for(unsigned i=0;i<d->length[k];i++)q->counts[d->index[k][i]]++;
        }
        q->elapsed++;
        if(s.pc==entry){q->rounds++;boundary=q->elapsed;}
    }
    q->partial=q->elapsed-boundary;
    q->state=s;
}
static unsigned mutations(CnBoard b,CnImage im,const CnPlan *p){
    unsigned bad=0;
    CnImage original=im;
    CnBoard prior=b;
#define ALTER(edit) do{edit;CHECK(!cn_build(&b,&im));bad++;im=original;b=prior;}while(0)
    ALTER(im.stage[0].row[0].next^=1);
    ALTER(im.stage[1].row[13].cost++);
    ALTER(im.stage[0].row[5].more^=1);
    ALTER(im.stage[15].row[0].more=1);
    ALTER(im.stage[0].row[0].reg^=1);
    ALTER(im.stage[0].row[0].flags^=1);
    ALTER(im.stage[0].row[0].counts[0]++);
    ALTER(im.stage[1].digit=im.stage[0].digit);
    ALTER(im.stage[1].pc++);
    ALTER(im.entry++);
    ALTER(im.size=0);
    ALTER(im.size=17);
    ALTER(b.bytes[im.entry]^=1);
    ALTER(b.bytes[(im.entry+1)&255]=0xb0|im.stage[1].digit);
    ALTER(b.bytes[(im.entry+1)&255]=0xc0|im.stage[1].digit);
    ALTER(b.mask[0]=0);
    ALTER(b.op[0]^=1);
    ALTER(b.link[0].trigger=3);
    ALTER(b.link[0].scale=1);
    ALTER(b.link[0].bias=-1);
    ALTER(b.link[0].mode=0);
    ALTER(b.link[0].field=4);
    ALTER(b.publish=1);
    Id4State s={.pc=im.entry,.regs=im.regs};
    CnReply q;
#define DENY(call) do{CHECK(!(call));bad++;}while(0)
    DENY(cn_measure(p,s,(UINT64_C(1)<<40)+1,&q));
    DENY(cn_run(p,s,(UINT64_C(1)<<48)+1,&q));
    s.pc++;
    DENY(cn_run(p,s,1,&q));
    s.pc--;
    s.regs^=1<<4;
    DENY(cn_measure(p,s,1,&q));
    s.regs^=1<<4;
    s.flags=16;
    DENY(cn_run(p,s,1,&q));
    return bad;
}
static unsigned transient(void){
    CnBoard b={.bytes={0xbf,0x10,0xcf,0xd2,0xfc,0xb1,0x20,0xc1,0xf8}};
    CnImage im={.size=2,.stage={{.pc=0,.digit=15},{.pc=5,.digit=1}}};
    for(unsigned x=0;x<16;x++){
        unsigned y=(2*x)%16;
        im.stage[0].row[x]=(CnRow){.next=y,.more=!y,.cost=y?5:4,.reg=y,
            .flags=(!y)+2*(x>=8)+4*(y>=8)+8*((x>=4&&x<12)?1:0)};
        im.stage[1].row[x]=(CnRow){.cost=4,.flags=3};
    }
    CnPlan *p=cn_build(&b,&im);
    CHECK(p);
    Delivery d=decode(&b);
    unsigned checked=0;
    for(unsigned x=0;x<16;x++){
        Id4State s={.ram=id4_set_ram(UINT64_MAX,15,x),.regs=15,.flags=15};
        CnReply a,r;
        for(unsigned n=0;n<=512;n++){
            scalar(&b,&d,s,n,false,&r);
            CHECK(cn_run(p,s,n,&a)&&matches(&a,&r));
            checked++;
        }
        scalar(&b,&d,s,16,true,&r);
        r.rounds=UINT64_C(1)<<40;
        r.elapsed+=8*(r.rounds-16);
        CHECK(cn_measure(p,s,r.rounds,&a)&&matches(&a,&r));
        checked++;
    }
    cn_free(p);
    return checked;
}
static void run(unsigned id,const CnBoard *b,const CnPlan *p,uint64_t setup,const Sample *inputs,
        unsigned n,unsigned kind,unsigned bits,bool timing){
    bool compare=bits>0&&bits<=16;
    unsigned trials=timing&&bits?7:1;
    uint64_t elapsed=0,rounds=0;
    Delivery d=decode(b);
    for(unsigned i=0;i<n;i++){
        elapsed+=inputs[i].want.elapsed;
        rounds+=inputs[i].want.rounds;
    }
    CnReply *outputs=calloc(n,sizeof *outputs);
    CHECK(outputs);
    for(unsigned t=0;t<trials;t++){
        uint64_t ns[2]={0};
        for(unsigned k=0;k<2;k++){
            unsigned method=(k+id+t)&1;
            if(!method&&!compare)continue;
            uint64_t begin=now();
            for(unsigned j=0;j<n;j++){
                const Sample *a=inputs+j;
                if(!method)scalar(b,&d,a->in,a->budget,kind,outputs+j);
                else if(kind)CHECK(cn_measure(p,a->in,a->budget,outputs+j));
                else CHECK(cn_run(p,a->in,a->budget,outputs+j));
            }
            ns[method]=now()-begin;
            for(unsigned j=0;j<n;j++)CHECK(matches(outputs+j,&inputs[j].want));
        }
        if(timing&&bits)printf("%u,%u,%u,%u,%u,%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%zu,%" PRIu64 ",%" PRIu64 "\n",
            id,kind,bits,t,n,ns[0],ns[1],setup,cn_bytes(p),elapsed,rounds);
    }
    free(outputs);
}
static void check_limbs(CnWide z){
    CHECK(z.lo==num(UINT64_MAX));
    CHECK(z.hi==num(UINT64_MAX));
}
static void powers(const CnBoard *b,const CnPlan *p){
    Id4State s=state();
    CnPower q;
    CHECK(!cn_power(p,s,65,&q));
    for(unsigned e=0;e<=64;e++){
        CHECK(cn_power(p,s,e,&q));
        check_limbs(q.elapsed);
        CHECK(id4_state_eq(q.state,state()));
        for(unsigned i=0;i<b->nl;i++)check_limbs(q.counts[i]);
        CHECK((e==64)==(q.state.ram==s.ram));
        if(e==64){
            CnReply a,c;
            CHECK(cn_measure(p,q.state,1,&a)&&cn_measure(p,s,1,&c));
            CHECK(matches(&a,&c));
        }
    }
}
int main(int argc,char **argv){
    bool timing=argc==2&&!strcmp(argv[1],"time");
    bool deploy=argc==2&&!strcmp(argv[1],"deploy");
    if(timing)puts("case,rounds_mode,bits,trial,batch,scalar_ns,lifted_ns,build_ns,bytes,elapsed,rounds");
    unsigned images=num(4096),rows=0,checks=0,dense=0,bad=0;
    for(unsigned id=0;id<images;id++){
        CnBoard b={0};
        CnImage im={0};
        read_plan(&b,&im);
        uint64_t start=now();
        CnPlan *p=cn_build(&b,&im);
        uint64_t setup=now()-start;
        CHECK(p);
        rows+=im.size*CN_VALUES;
        if(deploy)printf("%zu\n",cn_bytes(p));
        else{
            powers(&b,p);
            unsigned groups=num(256);
            for(unsigned h=0;h<groups;h++){
                unsigned bits=num(48),kind=num(1),n=num(65536);
                CHECK(n);
                Sample *inputs=calloc(n,sizeof *inputs);
                CHECK(inputs);
                for(unsigned j=0;j<n;j++)load(&b,inputs+j);
                run(id,&b,p,setup,inputs,n,kind,bits,timing);
                free(inputs);
                checks+=n;
                if(bits&&bits<=16)dense+=n;
            }
            if(!timing)bad+=mutations(b,im,p);
        }
        cn_free(p);
    }
    int c;
    do{c=getchar();}while(c==' '||c=='\n');
    CHECK(c==EOF);
    if(!timing&&!deploy){
        unsigned trans=transient();
        printf("images=%u rows=%u operand_checks=%u replies=%u scalar=%u rejected=%u transient=%u powers=%u\n",
            images,rows,rows*256,checks,dense,bad,trans,images*65);
    }
    return 0;
}
