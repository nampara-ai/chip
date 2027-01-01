#include "plan.h"
#include "include/id4_state.h"
#include <stdlib.h>

typedef struct {uint8_t col[16][16];} Matrix;
typedef struct {uint32_t n,v[129];} Big;
typedef struct {uint32_t next,cost,first;uint64_t hit;Matrix m;} Row;
typedef struct {
    uint32_t ids[257],prefix[257],lead,len,stop,used;
    unsigned rank[256];
    Matrix *path,*powers,*suffix;
} Profile;
struct Plan {
    unsigned k,slot[2],pos[15],size,limit,cap,count,bytes;
    Id4State guard;
    uint8_t rom[256];
    Profile *cache[8];
    Row rows[];
};

static uint32_t rd(const uint8_t *p){
    return p[0]|((uint32_t)p[1]<<8);
}
static uint32_t word(const uint8_t *p){
    return rd(p)|(rd(p+2)<<16);
}
static void wr(uint8_t *p,uint32_t n){
    p[0]=(uint8_t)n;
    p[1]=(uint8_t)(n>>8);
}
static void put(uint8_t *p,uint32_t n){
    wr(p,n);
    wr(p+2,n>>16);
}
static void small(Big *x,unsigned n){
    x->n=1;
    x->v[0]=n;
}
static void encode(uint8_t *out,const Big *x){
    put(out,x->n);
    for(unsigned i=0;i<x->n;i++)put(out+4+4*i,x->v[i]);
}
static void trim(Big *x){
    while(x->n>1&&!x->v[x->n-1])--x->n;
}
static unsigned divide(Big *x,unsigned sub,unsigned by){
    uint64_t b=sub;
    for(unsigned i=0;b;i++){
        uint64_t d=(uint64_t)x->v[i]-b;
        x->v[i]=(uint32_t)d;
        b=d>>63;
    }
    uint64_t r=0;
    for(unsigned i=x->n;i--;){
        r=(r<<32)|x->v[i];
        x->v[i]=(uint32_t)(r/by);
        r%=by;
    }
    trim(x);
    return (unsigned)r;
}
static void scale(Big *out,const Big *x,unsigned mul,unsigned add){
    uint64_t c=add;
    out->n=x->n;
    for(unsigned i=0;i<x->n;i++){
        c+=(uint64_t)x->v[i]*mul;
        out->v[i]=(uint32_t)c;
        c>>=32;
    }
    if(c)out->v[out->n++]=(uint32_t)c;
}
static void apply(uint8_t *out,const Matrix *m,const uint8_t *x){
    uint8_t y[16]={0};
    for(unsigned j=0;j<16;j++){
        unsigned a=x[j];
        for(unsigned i=0;i<16;i++)y[i]+=a*m->col[j][i];
    }
    for(unsigned i=0;i<16;i++)out[i]=y[i]&15;
}
static void multiply(Matrix *c,const Matrix *a,const Matrix *b){
    for(unsigned j=0;j<16;j++)apply(c->col[j],a,b->col[j]);
}
static void drop(Profile *p){
    free(p->powers);
    free(p->path);
    free(p->suffix);
    free(p);
}
void release_plan(Plan *p){
    if(!p)return;
    for(unsigned i=0;i<p->count;i++)drop(p->cache[i]);
    free(p);
}
Plan *load_plan(const uint8_t *image,size_t n){
    if(!image||n<HEADER)return NULL;
    unsigned k=image[0],size=k==1?16:256;
    if((k!=1&&k!=2)||n!=HEADER+size*STRIDE||image[1]>15||
       (k==2&&(image[2]>15||image[2]==image[1]))||image[6]>15||
       rd(image+8)>4096||!image[10]||image[10]>8)return NULL;
    unsigned bytes=sizeof(Plan)+size*sizeof(Row);
    Plan *p=calloc(1,bytes);
    if(!p)return NULL;
    p->k=k;p->size=size;p->limit=rd(image+8);p->cap=image[10];p->bytes=bytes;
    p->guard=(Id4State){0,rd(image+4),image[3],image[6]};
    p->slot[0]=image[1];p->slot[1]=k==2?image[2]:16;
    for(unsigned i=0,j=0;i<16;i++)if(i!=p->slot[0]&&i!=p->slot[1])p->pos[j++]=i;
    memcpy(p->rom,image+16,256);
    for(unsigned i=0;i<size;i++){
        const uint8_t *src=image+HEADER+i*STRIDE;
        Row *r=p->rows+i;
        r->next=src[0];r->cost=rd(src+2);r->first=rd(src+4);
        r->hit=word(src+8)|((uint64_t)word(src+12)<<32);
        if(r->next>=size||!r->cost||r->cost>256||r->first>r->cost||!!r->first!=!!r->hit)goto fail;
        for(unsigned j=0;j<16;j++)for(unsigned h=0;h<16;h++){
            unsigned v=src[16+j*16+h];
            if(v>15||(j>=16-k&&v!=(j==h))||(h>16-k&&j<16-k&&v))goto fail;
            r->m.col[h][j]=(uint8_t)v;
        }
    }
    return p;
fail:
    free(p);
    return NULL;
}
static unsigned storage(const Profile *c){
    return sizeof(Profile)+(c->len+c->used+(c->suffix?c->len-c->lead:0))*sizeof(Matrix);
}
static Profile *profile(Plan *p,unsigned q,unsigned *built,unsigned *place){
    unsigned i=0;
    while(i<p->count){
        const Profile *v=p->cache[i];
        if(v->ids[0]==q)break;
        if(v->stop==256&&v->rank[q]>v->lead)break;
        i++;
    }
    Profile *c;
    if(i<p->count)c=p->cache[i];
    else{
        c=calloc(1,sizeof *c);
        if(!c)return NULL;
        unsigned *seen=c->rank;
        c->stop=256;
        while(!seen[q]){
            unsigned j=c->len++;
            const Row *r=p->rows+q;
            seen[q]=j+1;
            if(r->first&&c->stop==256)c->stop=j;
            c->prefix[j+1]=c->prefix[j]+r->cost;
            c->ids[j]=q;
            q=r->next;
        }
        c->lead=seen[q]-1;
        c->ids[c->len]=q;
        c->path=malloc(c->len*sizeof(Matrix));
        if(!c->path){free(c);return NULL;}
        for(unsigned j=0;j<c->len;j++){
            const Matrix *m=&p->rows[c->ids[j]].m;
            if(!j||j==c->lead)c->path[j]=*m;
            else multiply(c->path+j,m,c->path+j-1);
        }
        *built=c->len;
    }
    *place=i;
    return c;
}
static void commit(Plan *p,Profile *c,unsigned i,uint8_t *io){
    if(i==p->count){
        if(i==p->cap){
            Profile *last=p->cache[--i];
            p->bytes-=storage(last);
            drop(last);
            put(io+48,1);
        }else p->count++;
        p->bytes+=storage(c);
    }
    memmove(p->cache+1,p->cache,i*sizeof c);
    p->cache[0]=c;
}
static unsigned locate(const Profile *c,unsigned t,unsigned *probes){
    unsigned a=0,b=c->len;
    while(b-a>1){
        ++*probes;
        unsigned m=(a+b)/2;
        if(c->prefix[m]<=t)a=m;
        else b=m;
    }
    return a;
}
const char *execute(Plan *p,uint8_t *io,size_t n){
    if(!p||!io||n!=PACKET||io[16]>1)return "invalid packet";
    for(unsigned i=0;i<16;i++)if(io[i]>15)return "invalid RAM";
    Big laps,elapsed,rounds;
    laps.n=word(io+INPUT);
    if(!laps.n||laps.n>128)return "budget width";
    for(unsigned i=0;i<laps.n;i++)laps.v[i]=word(io+INPUT+4+4*i);
    trim(&laps);
    unsigned q=io[p->slot[0]],mode=io[16],built=0,apps=0,probes=0;
    if(p->k==2)q+=16*io[p->slot[1]];
    put(io+48,0);
    unsigned place;
    Profile *c=profile(p,q,&built,&place);
    if(!c)return "profile allocation";
    unsigned lead=c->lead,period=c->len-lead,lap=c->prefix[c->len]-c->prefix[lead];
    unsigned offset=c->rank[q]-1,align=lead,base=c->prefix[lead];
    if(offset){
        align=offset==lead?0:c->len-offset;
        base=align?c->prefix[c->len]-c->prefix[offset]:0;
    }
    bool short_path=false,extra_lap=false;
    unsigned stop=c->stop,at=0,index,tail=0;
    if(stop<c->len)at=c->prefix[stop]+p->rows[c->ids[stop]].first;
    unsigned bound=laps.n==1?laps.v[0]:UINT32_MAX;
    uint64_t hit=0;
    if(at&&(mode?bound>stop:bound>=at)){
        index=stop;tail=at-c->prefix[stop];
        hit=p->rows[c->ids[stop]].hit;
        small(&elapsed,at);
        small(&rounds,stop+(tail==p->rows[c->ids[stop]].cost));
        small(&laps,0);
    }else if(bound<(mode?align:base)){
        short_path=true;
        unsigned start=c->prefix[offset];
        index=mode?offset+bound:locate(c,start+bound,&probes);
        if(!mode)tail=start+bound-c->prefix[index];
        small(&rounds,index-offset);
        small(&elapsed,c->prefix[index]-start+tail);
        small(&laps,0);
    }else{
        unsigned rem=divide(&laps,mode?align:base,mode?period:lap);
        index=mode?lead+rem:locate(c,c->prefix[lead]+rem,&probes);
        if(!mode)tail=c->prefix[lead]+rem-c->prefix[index];
        scale(&rounds,&laps,period,align+(index-lead));
        scale(&elapsed,&laps,lap,base+(c->prefix[index]-c->prefix[lead])+tail);
        extra_lap=offset>lead&&index>=offset;
    }
    unsigned bits=32*(laps.n-1);
    for(uint32_t t=laps.v[laps.n-1];t;t>>=1)bits++;
    bool overflow=extra_lap&&bits==p->limit;
    for(unsigned j=0;overflow&&j<bits;j++)overflow=(laps.v[j/32]>>(j%32))&1;
    if(bits>p->limit||overflow){
        if(place==p->count)drop(c);
        return "power storage budget";
    }
    if(offset&&align&&!short_path&&!c->suffix){
        Matrix *suffix=malloc(period*sizeof *suffix);
        if(!suffix)return "suffix allocation";
        for(unsigned j=period;j--;){
            const Matrix *m=&p->rows[c->ids[lead+j]].m;
            if(j+1==period)suffix[j]=*m;
            else multiply(suffix+j,suffix+j+1,m);
        }
        c->suffix=suffix;
        p->bytes+=period*sizeof *suffix;
        built+=period;
    }
    if(bits>c->used){
        Matrix *m=realloc(c->powers,bits*sizeof *m);
        if(!m){
            if(place==p->count)drop(c);
            return "power allocation";
        }
        c->powers=m;
        if(place<p->count)p->bytes+=(bits-c->used)*sizeof *m;
        built+=bits-c->used;
        for(unsigned j=c->used;j<bits;j++){
            if(!j)m[0]=c->path[c->len-1];
            else multiply(m+j,m+j-1,m+j-1);
        }
        c->used=bits;
    }
    commit(p,c,place,io);
    uint8_t x[16]={0};
    for(unsigned j=0;j<16-p->k;j++)x[j]=io[p->pos[j]];
    x[16-p->k]=1;
    if(!offset){
        unsigned head=index<lead?index:lead;
        if(head){apply(x,c->path+head-1,x);apps++;}
    }else if(short_path){
        for(unsigned j=offset;j<index;j++){
            apply(x,&p->rows[c->ids[j]].m,x);
            apps++;
        }
    }else if(align){
        apply(x,c->suffix+offset-lead,x);
        apps++;
    }
    for(unsigned j=0;j<bits;j++)if((laps.v[j/32]>>(j%32))&1){
        apply(x,c->powers+j,x);apps++;
    }
    if(!short_path&&index>lead){apply(x,c->path+index-1,x);apps++;}
    Id4State s=p->guard;
    for(unsigned j=0;j<16-p->k;j++)s.ram=id4_set_ram(s.ram,p->pos[j],x[j]);
    for(unsigned j=0;j<p->k;j++)s.ram=id4_set_ram(s.ram,p->slot[j],c->ids[index]>>(4*j));
    for(unsigned j=0;j<tail;j++)s=id4_step(s,p->rom[s.pc]);
    for(unsigned j=0;j<16;j++)io[j]=id4_get_ram(s,j);
    io[17]=s.flags;io[18]=s.pc;wr(io+20,s.regs);wr(io+22,tail);
    put(io+24,(uint32_t)hit);put(io+28,(uint32_t)(hit>>32));
    put(io+32,built);put(io+36,apps);put(io+40,p->bytes);
    wr(io+44,offset?0:lead);wr(io+46,period);put(io+52,lap);put(io+56,c->used);put(io+60,probes);
    encode(io+ELAPSED,&elapsed);encode(io+ROUNDS,&rounds);
    return NULL;
}
