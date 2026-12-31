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

static uint64_t classes,branches,transforms,inputs;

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

typedef struct {
    unsigned cost,exitpc,reg,flags,keep,hit,more,out,delta;
    unsigned counts[512];
    bool visited;
    unsigned writes,vary,seen[16];
    uint64_t maps[16];
} Leaf;

typedef struct {
    unsigned digit;
    int children[16];
    bool visited;
} Decision;

static Leaf leaves[4096];
static Decision nodes[4096];

static int edge(unsigned n,unsigned m) {
    int x;
    require(scanf("%d",&x)==1&&x>=-(int)m&&x<=(int)n);
    return x;
}

static void load_leaf(Leaf *l,unsigned *mask,unsigned pc,unsigned d,unsigned entry) {
    l->cost=readu();
    l->exitpc=readu();
    l->reg=readu();
    l->flags=readu();
    l->keep=readu();
    l->hit=readu();
    l->more=readu();
    l->out=readu();
    l->delta=readu();
    require(l->cost&&l->cost<=256&&l->exitpc<256&&l->delta==((l->exitpc-pc)&255));
    require(l->more==(l->exitpc!=entry)&&l->reg<16&&l->hit<=1&&l->out<16);
    require(l->flags<16&&l->keep<16&&!(l->flags&l->keep));
    for(unsigned j=0;j<nl;j++)l->counts[j]=readu();
    l->writes=l->vary=0;
    l->visited=false;
    unsigned nm=readu();
    require(nm<16);
    for(unsigned j=0;j<nm;j++){
        unsigned key=readu(),vary=readu();
        require(key<16&&key!=d&&mask[key]&&vary<=1&&!(l->writes&(1U<<key)));
        l->maps[key]=ram();
        l->seen[key]=0;
        l->writes|=1U<<key;
        if(vary){
            l->vary|=1U<<key;
            transforms++;
        }else require(l->maps[key]==(l->maps[key]&15)*UINT64_C(0x1111111111111111));
    }
}

static uint64_t apply(Leaf *l,uint64_t before,unsigned d) {
    uint64_t out=id4_set_ram(before,(int)d,(uint8_t)l->out);
    for(unsigned writes=l->writes;writes;writes&=writes-1){
        unsigned k=(unsigned)__builtin_ctz(writes);
        unsigned value=(unsigned)((before>>(4*k))&15);
        unsigned digit=(unsigned)((l->maps[k]>>(4*value))&15);
        out=id4_set_ram(out,(int)k,(uint8_t)digit);
        if((l->vary&(1U<<k))&&!(l->seen[k]&(1U<<value))){
            inputs++;
            l->seen[k]|=1U<<value;
        }
    }
    return out;
}

static void profile(void) {
    unsigned regs=readu(),layers=readu(),entry=readu(),n=readu();
    require(regs<65536&&!(regs&15)&&entry<256&&layers==16);
    for(unsigned j=0;j<n;j++)window(entry,true);
    unsigned pc=entry,mask[16]={0};
    uint64_t owned=0;
    for(unsigned layer=0;layer<layers;layer++){
        require(readu()==pc);
        unsigned d=readu(),product=readu(),nlv=readu(),nd=readu();
        require(d<16&&!mask[d]&&rom[pc]==176+d&&nlv&&nlv<=4096&&nd<=4096);
        unsigned size=1,values[16][16],width[16]={0};
        mask[d]=65535;
        const uint64_t local=UINT64_C(15)<<(4*d);
        owned|=local;
        for(unsigned j=0;j<16;j++){
            require(readu()==mask[j]);
            if(!mask[j])continue;
            for(unsigned v=0;v<16;v++)if(mask[j]&(1U<<v))values[j][width[j]++]=v;
            require(size<=65536/width[j]);
            size*=width[j];
        }
        require(size/16==product);
        int roots[16];
        for(unsigned j=0;j<16;j++)roots[j]=edge(nlv,nd);
        for(unsigned j=0;j<nd;j++){
            Decision *node=&nodes[j];
            node->digit=readu();
            require(node->digit<16&&node->digit!=d&&mask[node->digit]);
            node->visited=false;
            for(unsigned k=0;k<16;k++)node->children[k]=edge(nlv,j);
        }
        for(unsigned j=0;j<nlv;j++)load_leaf(&leaves[j],mask,pc,d,entry);
        unsigned next[16]={0},nextpc=256;
        for(unsigned index=0;index<size;index++){
            uint64_t base=0;
            unsigned code=index;
            for(unsigned j=0;j<16;j++)if(width[j]){
                unsigned v=values[j][code%width[j]];
                code/=width[j];
                base|=(uint64_t)v<<(4*j);
            }
            int id=roots[(base>>(4*d))&15];
            while(id<0){
                Decision *a=&nodes[-id-1];
                a->visited=true;
                id=a->children[(base>>(4*a->digit))&15];
            }
            require(id>0);
            Leaf *l=&leaves[id-1];
            unsigned samples=l->visited?1:16;
            l->visited=true;
            for(unsigned z=0;z<samples;z++){
                unsigned flags=(index+z+layer)&15,scratch=(z*7+index*3+layer)&15;
                uint64_t original=(id4_mix64(visits+39)&~owned)|base;
                Id4State s={original,(uint16_t)(regs|scratch),(uint8_t)pc,(uint8_t)flags};
                unsigned counts[512]={0};
                uint64_t seen=0;
                for(unsigned k=0;k<l->cost;k++){
                    seen|=tick(&s,counts);
                    const unsigned op=rom[s.pc];
                    bool opens=(op>>4)==11&&!(owned&(UINT64_C(15)<<(4*(op&15))));
                    require((s.pc==entry||opens)==(k+1==l->cost));
                }
                require(s.pc==l->exitpc&&s.flags==((flags&l->keep)|l->flags)&&s.regs==(regs|l->reg));
                require(l->hit==(seen!=0)&&s.ram==apply(l,original,d));
                for(unsigned j=0;j<nl;j++)require(counts[j]==l->counts[j]);
                if((original^s.ram)&(owned^local))feedback++;
                if(s.pc!=entry){
                    require(nextpc==256||nextpc==s.pc);
                    nextpc=s.pc;
                    for(unsigned j=0;j<16;j++)if(mask[j])next[j]|=1U<<id4_get_ram(s,(int)j);
                }
                visits++;
            }
            positions++;
        }
        require((nextpc<256)==(layer+1<layers));
        for(unsigned k=0;k<nlv;k++)require(leaves[k].visited);
        for(unsigned k=0;k<nd;k++)require(nodes[k].visited);
        memcpy(mask,next,sizeof(mask));
        pc=nextpc;
        classes+=nlv;
        branches+=nd;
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
    require(classes&&publications&&feedback&&branches&&inputs&&visits==positions+15*classes);
    printf("roms=%u windows=%" PRIu64 " public=%" PRIu64 " decisions=%" PRIu64
           " classes=%" PRIu64 " maps=%" PRIu64 " map_inputs=%" PRIu64 " rows=%" PRIu64
           " visits=%" PRIu64 " ancestor_changes=%" PRIu64 " clocks=%" PRIu64 "\n",
           images,windows,publications,branches,classes,transforms,inputs,positions,visits,feedback,scalars);
    return 0;
}
