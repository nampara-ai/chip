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
    s.pc=(uint8_t)readu();
    s.regs=(uint16_t)readu();
    s.flags=(uint8_t)readu();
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

static void window(void) {
    Id4State s=next_state();
    unsigned limit=readu(),elapsed=readu(),counts[512]={0};
    uint64_t hit=read64(),actual=0;
    Id4State goal=next_state();
    unsigned t=0;
    while(t<limit&&!actual){
        actual=tick(&s,counts);
        t++;
    }
    require(elapsed==t&&actual==hit&&id4_state_eq(s,goal));
    for(unsigned j=0;j<nl;j++)require(readu()==counts[j]);
    windows++;
    if(actual)publications++;
}

static void profile(void) {
    unsigned regs=readu(),layers=readu(),renewal=readu(),n=readu();
    for(unsigned j=0;j<n;j++)window();
    unsigned entry=0,next=0,depth=0;
    uint64_t owned=0,prior=0;
    for(unsigned layer=0;layer<layers;layer++){
        unsigned pc=readu(),d=readu(),digit[3];
        require(d&&d<=3&&pc<256&&(!renewal||d==1));
        if(!layer)entry=pc;
        else require(pc==next);
        uint64_t local=0;
        for(unsigned j=0;j<d;j++){
            digit[j]=readu();
            require(digit[j]<16);
            local|=UINT64_C(15)<<(4*digit[j]);
        }
        require(!(local&owned));
        owned|=local;
        uint64_t handoff=0;
        unsigned continuing=0;
        for(unsigned u=0;u<(1u<<(4*d));u++){
            unsigned cost=readu(),exitpc=readu(),reg=readu(),flags=readu(),keep=readu(),hit=readu(),more=readu(),v=readu();
            unsigned expected[512];
            for(unsigned j=0;j<nl;j++)expected[j]=readu();
            uint64_t out=renewal?ram():0;
            require(cost>0&&cost<=256&&more==(exitpc!=entry)&&v<(1u<<(4*d)));
            if(more){
                if(continuing)require(next==exitpc&&handoff==out);
                handoff=out;
                next=exitpc;
                continuing++;
            }
            const unsigned trials=renewal?16:4;
            for(unsigned sample=0;sample<trials;sample++){
                unsigned z=(u*73+layer*29+sample*17)&255;
                Id4State s={id4_mix64(visits+41), (uint16_t)(regs|(z&15)),(uint8_t)pc,(uint8_t)(z>>4)};
                if(renewal)s.ram=(s.ram&~owned)|prior;
                for(unsigned j=0;j<d;j++)s.ram=id4_set_ram(s.ram,(int)digit[j],(uint8_t)(u>>(4*j)));
                uint64_t original=s.ram;
                unsigned final=(s.flags&keep)|flags;
                unsigned counts[512]={0};
                uint64_t seen=0;
                for(unsigned k=0;k<cost;k++){
                    seen|=tick(&s,counts);
                    require(s.pc!=entry||k+1==cost);
                }
                require(s.pc==exitpc&&s.flags==final&&s.regs==(regs|reg)&&hit==(seen!=0));
                if(renewal){
                    require((s.ram&owned)==out&&((s.ram^original)&~owned)==0);
                    if((original^s.ram)&(owned^local))feedback++;
                }else require(((s.ram^original)&~local)==0);
                for(unsigned j=0;j<d;j++)require(id4_get_ram(s,(int)digit[j])==((v>>(4*j))&15));
                for(unsigned j=0;j<nl;j++)require(counts[j]==expected[j]);
                visits++;
            }
            positions++;
        }
        require((continuing!=0)==(layer+1<layers));
        prior=handoff;
        depth+=d;
        require(depth<=16);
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
    require(positions&&publications&&feedback);
    printf("roms=%u windows=%" PRIu64 " public=%" PRIu64 " rows=%" PRIu64 " visits=%" PRIu64 " ancestor_changes=%" PRIu64 " clocks=%" PRIu64 "\n",images,windows,publications,positions,visits,feedback,scalars);
    return 0;
}
