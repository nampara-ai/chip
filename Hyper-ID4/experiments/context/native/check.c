#include "id4_state.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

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
static uint64_t windows,visits,scalars,positions,feedback,publications;

static void require(int ok) {
    if (!ok) {
        fprintf(stderr,"mismatch at window %" PRIu64 " row %" PRIu64 " visit %" PRIu64 "\n",windows,positions,visits);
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

static uint64_t contexts,unsynchronized,exits;

static void window(unsigned entry,bool check) {
    Id4State s=next_state();
    unsigned limit=readu(),elapsed=readu(),counts[512]={0};
    uint64_t hit=read64(),actual=0;
    Id4State goal=next_state();
    unsigned partial=readu(),completed=readu(),suffix=readu();
    require(limit<=65537&&partial<256);
    if(check)require((partial==0)==(s.pc==entry));
    unsigned t=0,rounds=0;
    while(t<limit&&!actual){
        actual=tick(&s,counts);
        t++;
        partial++;
        if(s.pc==entry){
            rounds++;
            partial=0;
        }
    }
    require(elapsed==t&&actual==hit&&id4_state_eq(s,goal));
    if(check)require(rounds==completed&&partial==suffix);
    for(unsigned j=0;j<nl;j++)require(readu()==counts[j]);
    windows++;
    if(actual)publications++;
}

static void profile(void) {
    unsigned regs=readu(),layers=readu(),entry=readu(),n=readu();
    require(regs<65536&&!(regs&15)&&entry<256&&(!layers||layers==16));
    for(unsigned j=0;j<n;j++)window(entry,layers>0);
    unsigned pc=entry,size=1;
    uint64_t owned=0,prior[32]={0};
    for(unsigned layer=0;layer<layers;layer++){
        require(readu()==pc);
        const unsigned d=readu();
        require(d<16&&rom[pc]==176+d&&readu()==size);
        for(unsigned i=0;i<size;i++)require(ram()==prior[i]);
        const uint64_t local=UINT64_C(15)<<(4*d);
        require(!(local&owned));
        owned|=local;
        uint64_t next[32]={0};
        unsigned nextpc=0,degree=0;
        contexts+=size;
        if(size>1)unsynchronized++;
        for(unsigned index=0;index<size;index++)for(unsigned u=0;u<16;u++){
            unsigned cost=readu(),exitpc=readu(),reg=readu(),flags=readu(),keep=readu(),hit=readu();
            unsigned more=readu(),v=readu(),dest=readu();
            uint64_t out=ram();
            unsigned expected[512];
            for(unsigned j=0;j<nl;j++)expected[j]=readu();
            require(cost>0&&cost<=256&&exitpc<256&&more==(exitpc!=entry)&&v<16);
            require(reg<16&&flags<16&&keep<16&&!(flags&keep));
            require(!(out&~owned)&&((out>>(4*d))&15)==v);
            if(more){
                require(degree==0||nextpc==exitpc);
                nextpc=exitpc;
                unsigned i=0;
                while(i<degree&&next[i]!=out)i++;
                if(i==degree){
                    require(degree<32);
                    next[degree++]=out;
                }
                require(dest==i+1);
                exits++;
            }else require(dest==0);
            for(unsigned sample=0;sample<16;sample++){
                unsigned scratch=(u*7+layer*9+sample*3+index*5)&15;
                Id4State s={id4_mix64(visits+41),(uint16_t)(regs|scratch),(uint8_t)pc,(uint8_t)sample};
                s.ram=(s.ram&~owned)|prior[index]|((uint64_t)u<<(4*d));
                uint64_t original=s.ram;
                unsigned final=(s.flags&keep)|flags;
                unsigned counts[512]={0};
                uint64_t seen=0;
                for(unsigned k=0;k<cost;k++){
                    seen|=tick(&s,counts);
                    const unsigned op=rom[s.pc];
                    const bool opens=(op>>4)==11&&!(owned&(UINT64_C(15)<<(4*(op&15))));
                    require((s.pc==entry||opens)==(k+1==cost));
                }
                require(s.pc==exitpc&&s.flags==final&&s.regs==(regs|reg)&&hit==(seen!=0));
                require((s.ram&owned)==out&&((s.ram^original)&~owned)==0);
                if((original^s.ram)&(owned^local))feedback++;
                for(unsigned j=0;j<nl;j++)require(counts[j]==expected[j]);
                visits++;
            }
            positions++;
        }
        require((degree!=0)==(layer+1<layers));
        for(unsigned j=0;j<degree;j++)prior[j]=next[j];
        size=degree;
        pc=nextpc;
    }
}

int main(void) {
    unsigned images=readu();
    for(unsigned j=0;j<images;j++){
        unsigned profiles=setup();
        for(unsigned k=0;k<profiles;k++)profile();
    }
    char extra;
    require(scanf(" %c",&extra)==EOF);
    require(positions&&publications&&feedback&&unsynchronized&&positions==contexts*16&&visits==positions*16);
    printf("roms=%u windows=%" PRIu64 " public=%" PRIu64 " contexts=%" PRIu64
           " multi_context_stages=%" PRIu64 " continuations=%" PRIu64 " rows=%" PRIu64
           " visits=%" PRIu64 " ancestor_changes=%" PRIu64 " clocks=%" PRIu64 "\n",
           images,windows,publications,contexts,unsynchronized,exits,positions,visits,feedback,scalars);
    return 0;
}
