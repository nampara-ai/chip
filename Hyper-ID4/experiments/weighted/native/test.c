#define _POSIX_C_SOURCE 200809L
#include "weighted.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define CHECK(e) do{if(!(e)){fprintf(stderr,"line %d %s\n",__LINE__,#e);exit(1);}}while(0)

static uint64_t now(void){
    struct timespec t;
    CHECK(!clock_gettime(CLOCK_MONOTONIC,&t));
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}
static uint64_t num(void){
    uint64_t v;
    CHECK(scanf("%" SCNu64,&v)==1);
    return v;
}
static int32_t child(void){
    int32_t v;
    CHECK(scanf("%" SCNd32,&v)==1);
    return v;
}
static Id4State state(void){
    Id4State s={0};
    s.pc=(uint8_t)num();
    s.regs=(uint16_t)num();
    s.flags=(uint8_t)num();
    s.ram=num();
    return s;
}
static void pattern(Id4State *s,Id4State *m){
    uint64_t n=num();
    CHECK(n<=21);
    int prev=-1;
    for(uint64_t j=0;j<n;j++){
        uint64_t v=num();
        CHECK(v<336);
        int i=(int)(v>>4);
        CHECK(i>prev);
        prev=i;
        if(i<4){
            s->regs=id4_set_reg(s->regs,i,v&15);
            m->regs=id4_set_reg(m->regs,i,15);
        }else if(i==4){
            s->flags=v&15;
            m->flags=15;
        }else{
            s->ram=id4_set_ram(s->ram,i-5,v&15);
            m->ram=id4_set_ram(m->ram,i-5,15);
        }
    }
}
static void rule(WRule *r){
    r->left=child();
    r->right=child();
    r->guard.pc=(uint8_t)num();
    r->patch.pc=(uint8_t)num();
    r->clocks=num();
    r->rounds=num();
    pattern(&r->guard,&r->read);
    pattern(&r->patch,&r->write);
}
static unsigned mutations(WImage img,WRule *nodes,Id4State s){
    WRule *r=nodes+img.size-1,original=*r;
    unsigned bad=0;
#define ALTER(x) do{ x; CHECK(!weighted_verify(&img)); *r=original; bad++; }while(0)
    ALTER(r->clocks++);
    ALTER(r->rounds++);
    ALTER(r->left=(int32_t)img.size);
    ALTER(r->patch.pc++);
    ALTER(r->patch.ram^=1);
    ALTER(r->guard.regs^=16);
    ALTER(r->read.regs^=240);
    ALTER(r->write.flags^=15);
    WRule first=nodes[0];
    nodes[0].clocks++;
    CHECK(!weighted_verify(&img));
    nodes[0]=first;
    nodes[0].read.ram=0;
    nodes[0].guard.ram=0;
    CHECK(!weighted_verify(&img));
    nodes[0]=first;
    Id4State out={0};
    CHECK(!weighted_prefix(&img,s,r->clocks+1,&out));
    s.regs^=16;
    CHECK(!weighted_prefix(&img,s,1,&out));
    CHECK(weighted_verify(&img));
    return bad+4;
}
static Id4State scalar(const WImage *w,Id4State s,uint64_t t){
    for(uint64_t i=0;i<t;i++)s=id4_step(s,w->rom[s.pc]);
    return s;
}
static void race(unsigned board,const WImage *w,Id4State s,uint64_t verify){
    enum { N=32 };
    const unsigned spans[]={64,4096,131072,1048576};
    Id4State expected[N],actual[N],input[N];
    uint64_t deadlines[N];
    for(unsigned h=0;h<4;h++){
        for(unsigned j=0;j<N;j++){
            deadlines[j]=spans[h]-j;
            input[j]=s;
            input[j].regs^=(j&15)<<12;
        }
        for(unsigned k=0;k<7;k++){
            uint64_t duration[2];
            for(unsigned round=0;round<2;round++){
                unsigned m=(round+k+board)&1;
                uint64_t t=now();
                if(m){
                    for(unsigned j=0;j<N;j++)CHECK(weighted_prefix(w,input[j],deadlines[j],actual+j));
                }else{
                    for(unsigned j=0;j<N;j++)expected[j]=scalar(w,input[j],deadlines[j]);
                }
                duration[m]=now()-t;
            }
            for(unsigned j=0;j<N;j++)CHECK(id4_state_eq(expected[j],actual[j]));
            printf("%u,%u,%u,%u,%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%zu\n",board,spans[h],k,N,
                duration[0],duration[1],verify,w->size*sizeof(WRule));
        }
    }
}
int main(int argc,char **argv){
    bool deploy=argc==2&&!strcmp(argv[1],"deploy");
    bool timing=argc==2&&!strcmp(argv[1],"time");
    uint64_t images=num(),leaves=0,total=0,checked=0,bad=0,charge=0;
    if(timing)puts("board,horizon,trial,batch,scalar_ns,prefix_ns,verify_ns,rule_bytes");
    for(unsigned j=0;j<images;j++){
        unsigned phase=(unsigned)num();
        size_t n=num(),queries=num();
        CHECK(n>0&&n<=65536&&phase<=255);
        Id4State s=state();
        uint8_t rom[256];
        for(unsigned i=0;i<256;i++)rom[i]=(uint8_t)num();
        WRule *nodes=calloc(n,sizeof *nodes);
        CHECK(nodes);
        for(size_t i=0;i<n;i++){
            rule(nodes+i);
            if(nodes[i].left<0)leaves++;
        }
        WImage img={rom,nodes,n,(uint8_t)phase};
        uint64_t begin=now();
        CHECK(weighted_verify(&img));
        uint64_t verify=now()-begin;
        const WRule *r=nodes+n-1;
        charge+=r->clocks;
        total+=n;
        for(size_t i=0;i<queries;i++){
            Id4State in=state(),out={0};
            uint64_t t=num();
            Id4State expected=state();
            CHECK(weighted_prefix(&img,in,t,&out));
            CHECK(id4_state_eq(out,expected));
            checked++;
        }
        if(deploy){
            Id4State end;
            CHECK(weighted_prefix(&img,s,r->clocks,&end));
            printf("%" PRIu64 " %u %u %u %" PRIu64 "\n",r->clocks,end.pc,end.regs,end.flags,end.ram);
        }else if(r->rounds>1){
            if(timing)race(j,&img,s,verify);
            else bad+=mutations(img,nodes,s);
        }
        free(nodes);
    }
    int ch;
    do{ch=getchar();}while(ch==' '||ch=='\n');
    CHECK(ch==EOF);
    if(!timing&&!deploy)printf("images=%" PRIu64 " leaves=%" PRIu64 " joins=%" PRIu64 " queries=%" PRIu64
        " rejected=%" PRIu64 " verified_clocks=%" PRIu64 "\n",images,leaves,total-leaves,checked,bad,charge);
    return 0;
}
