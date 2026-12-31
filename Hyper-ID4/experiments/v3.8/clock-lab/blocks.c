#include "layer4/jit_compiler.c"
#include <assert.h>

#ifndef PANELS
#define PANELS 1
#endif
_Static_assert(PANELS>=1 && PANELS<=64,"panel count");
enum { LIMIT=16, TABLE=1<<WS_INPUTS };
typedef struct {
    uint64_t bit[WS_INPUTS];
    uint32_t next;
} Group;

typedef struct {
    Id4Rom rom;
    Id4State entry;
    Stream s;
    unsigned setup;
    unsigned bits,terms,ell,count,rank,scale;
    uint32_t mask[TABLE],reduce;
    int64_t coeff[TABLE],base;
    Group tab[4][256];
    uint64_t *prefix;
    uint32_t *word;
} Model;

static void walsh(int64_t *z,unsigned n) {
    for(unsigned b=1;b<n;b*=2)
        for(unsigned j=0;j<n;j+=2*b)
            for(unsigned k=j;k<j+b;k++){
                int64_t a=z[k],c=z[k+b];
                z[k]=a+c;
                z[k+b]=a-c;
            }
}

static uint32_t jump(const Stream *s,uint32_t x,unsigned n) {
    Stream copy=*s;
    copy.seed=x;
    return stream_advance(&copy,n);
}

static unsigned price(const Stream *s,uint32_t x) {
    return s->cost[stream_gather(x,s->domain)];
}

static void groups(Model *p) {
    const Stream *s=&p->s;
    unsigned bytes=(s->width+7)/8;
    for(unsigned j=0;j<bytes;j++){
        Group *g=p->tab[j];
        memset(g,0,sizeof p->tab[j]);
        for(unsigned l=0;l<8 && 8*j+l<s->width;l++){
            unsigned b=1u<<l;
            uint32_t x=b<<(j*8);
            for(unsigned k=0;k<64;k++){
                unsigned a=stream_gather(x,s->domain);
                for(unsigned i=0;i<p->bits;i++)g[b].bit[i]|=(uint64_t)((a>>i)&1)<<k;
                x=stream_apply(s->row,s->width,x);
            }
            g[b].next=x;
            for(unsigned y=1;y<b;y++){
                g[b+y].next=x^g[y].next;
                for(unsigned i=0;i<p->bits;i++)g[b+y].bit[i]=g[b].bit[i]^g[y].bit[i];
            }
        }
    }
}

static uint32_t together(const Model *p,uint32_t x,uint32_t *next) {
    Group a=p->tab[0][x&255];
    for(unsigned j=1;j<(p->s.width+7)/8;j++){
        const Group *b=&p->tab[j][(x>>(8*j))&255];
        a.next^=b->next;
        for(unsigned i=0;i<p->bits;i++)a.bit[i]^=b->bit[i];
    }
    int64_t ticks=p->base*64;
    for(unsigned j=0;j<p->terms;j++){
        uint64_t v=0;
        for(uint32_t m=p->mask[j];m;m&=m-1)v^=a.bit[__builtin_ctz(m)];
        ticks+=p->coeff[j]*(64-2*__builtin_popcountll(v));
    }
    assert(ticks>0 && ticks%p->scale==0);
    *next=a.next;
    return (unsigned)(ticks>>p->bits);
}

static void decompose(Model *p) {
    const Stream *s=&p->s;
    p->bits=__builtin_popcount(s->domain);
    p->scale=1u<<p->bits;
    int64_t w[TABLE]={0};
    for(unsigned i=0;i<p->scale;i++)w[i]=s->cost[i];
    walsh(w,p->scale);
    p->base=w[0];
    p->terms=0;
    for(unsigned i=1;i<p->scale;i++)if(w[i]){
        p->mask[p->terms]=i;
        p->coeff[p->terms++]=w[i];
    }
    walsh(w,p->scale);
    for(unsigned i=0;i<p->scale;i++)assert(w[i]==p->scale*s->cost[i]);
}

static unsigned span(Model *p,uint32_t *basis) {
    const Stream *s=&p->s;
    uint32_t pivot[WS_MAX]={0},tag[WS_MAX]={0},x=s->seed;
    for(unsigned r=0;r<=LIMIT;r++){
        uint32_t v=x,u=1u<<r;
        while(v){
            unsigned b=__builtin_ctz(v);
            if(!pivot[b]){
                pivot[b]=v;
                tag[b]=u;
                break;
            }
            v^=pivot[b];
            u^=tag[b];
        }
        if(!v){
            p->reduce=u^(1u<<r);
            return r;
        }
        if(r==LIMIT)break;
        basis[r]=x;
        x=jump(s,x,p->ell);
    }
    return 0;
}

static uint64_t build(Model *p) {
    Stream *s=&p->s;
    unsigned w=s->width;
    assert(w>=2 && w<=32 && w%2==0 && s->seed);
    p->ell=(1u<<(w/2))+1;
    p->count=((1u<<(w/2))-1)*PANELS;
    uint32_t basis[LIMIT]={0};
    p->rank=span(p,basis);
    assert(p->rank==w/2);
    unsigned n=1u<<p->rank;
    decompose(p);
    groups(p);
    int64_t *hist=calloc(n,sizeof(*hist));
    p->prefix=calloc(p->count+1,sizeof(*p->prefix));
    p->word=calloc(p->count+1,sizeof(*p->word));
    assert(hist && p->prefix && p->word);
    uint32_t planes[2][WS_MAX]={{0}};
    for(unsigned b=0;b<w;b++)for(unsigned j=0;j<p->rank;j++)
        planes[0][b]|=((basis[j]>>b)&1u)<<j;
    for(unsigned part=0;part<PANELS;part++){
        unsigned from=(part*p->ell)/PANELS,to=((part+1)*p->ell)/PANELS;
        if(part)memset(hist,0,n*sizeof(*hist));
        uint32_t start[LIMIT]={0};
        for(unsigned b=0;b<w;b++)for(unsigned j=0;j<p->rank;j++)
            start[j]|=((planes[from&1][b]>>j)&1u)<<b;
        for(unsigned i=from;i<to;i++){
            uint32_t *curr=planes[i&1],*next=planes[1-(i&1)],out[WS_INPUTS];
            unsigned k=0;
            for(uint32_t a=s->domain;a;a&=a-1)out[k++]=curr[__builtin_ctz(a)];
            for(unsigned j=0;j<p->terms;j++){
                uint32_t v=0;
                for(uint32_t a=p->mask[j];a;a&=a-1)v^=out[__builtin_ctz(a)];
                hist[v]+=p->coeff[j];
            }
            for(unsigned b=0;b<w;b++)next[b]=stream_combine(curr,s->row[b]);
        }
        walsh(hist,n);
        uint32_t h=1;
        for(unsigned j=part;j<p->count;j+=PANELS){
            assert(h && h<n && (j==part || h!=1));
            int64_t cost=hist[h]+p->base*(to-from);
            assert(cost>0 && cost%p->scale==0 && cost<=(int64_t)p->scale*(to-from)*s->limit);
            p->prefix[j+1]=cost>>p->bits;
            p->word[j]=stream_combine(start,h);
            h<<=1;
            if(h>=n)h^=n|p->reduce;
        }
        assert(h==1);
    }
    for(unsigned j=0;j<p->count;j++)p->prefix[j+1]+=p->prefix[j];
    p->word[p->count]=p->word[0];
    uint64_t total=(uint64_t)p->base*(UINT64_C(1)<<(w-p->bits))-s->cost[0];
    assert(p->prefix[p->count]==total);
    free(hist);
    return total;
}

static void release(Model *p) {
    free(p->prefix);
    free(p->word);
    p->prefix=NULL;
    p->word=NULL;
}

static bool prepare(Model *p,const uint8_t *bytes,unsigned len) {
    memset(p,0,sizeof *p);
    id4_rom_init(&p->rom,bytes,len);
    Id4State t={0};
    bool tried[256]={false};
    Flow g;
    Wiring out;
    for(unsigned i=0;i<256;i++,t=id4_step_rom(t,&p->rom)){
        unsigned pc=t.pc;
        if(tried[pc])continue;
        tried[pc]=true;
        if(!compile_flow(&g,&p->rom,pc,&out))continue;
        bool guarded=true;
        for(int j=0;j<4;j++)
            if(g.region.entry.guard[j]>=0 && id4_get_reg(t,j)!=g.region.entry.guard[j])guarded=false;
        if(!guarded)continue;
        Stream candidate={0};
        if(!stream_certify(&candidate,&g,&out,&p->rom,pc))continue;
        if(stream_gather(t.ram,candidate.core)!=candidate.seed || (candidate.width&1))continue;
        p->entry=t;
        p->setup=i;
        p->s=candidate;
        return true;
    }
    return false;
}

static uint64_t nanos(void) {
    struct timespec ts;
    assert(!clock_gettime(CLOCK_MONOTONIC,&ts));
    return (uint64_t)ts.tv_sec*1000000000+ts.tv_nsec;
}

static Id4State replay(const Model *p,Id4State s,uint64_t ticks) {
    while(ticks--)s=id4_step_rom(s,&p->rom);
    return s;
}

static Id4State recover(const Model *p,uint32_t x,uint64_t n) {
    const Stream *s=&p->s;
    Id4State st=p->entry;
    st.ram=(st.ram&~s->core)|stream_expand(x,s->core);
    uint64_t open=s->n_hold ? UINT64_MAX>>(64-s->n_hold) : 0;
    unsigned bound=1+s->width+s->width*(s->width-1)/2;
    unsigned visits=0;
    while(open && n){
        assert(++visits<=bound);
        --n;
        x=stream_apply(s->inverse,s->width,x);
        for(uint64_t todo=open;todo;todo&=todo-1){
            unsigned j=__builtin_ctzll(todo);
            StreamHold h=s->hold[j];
            unsigned v=stream_gather(x,h.domain);
            if(!((h.reset>>v)&1))continue;
            unsigned pos=h.field;
            uint64_t bit=(h.value>>v)&1;
            open^=UINT64_C(1)<<j;
            if(pos<REG_BASE)st.ram=(st.ram&~(UINT64_C(1)<<pos))|(bit<<pos);
            else if(pos<FLAG_BASE){
                pos-=REG_BASE;
                st.regs=(uint16_t)((st.regs&~(1u<<pos))|(bit<<pos));
            }else{
                pos-=FLAG_BASE;
                st.flags=(uint8_t)((st.flags&~(1u<<pos))|(bit<<pos));
            }
        }
    }
    return st;
}

static Id4State query(const Model *p,uint64_t n,uint64_t *rounds,uint64_t *spent) {
    *rounds=0;
    *spent=0;
    if(n<=p->setup)return replay(p,(Id4State){0},n);
    n-=p->setup;
    const Stream *s=&p->s;
    uint64_t lap=p->prefix[p->count],q=n/lap,t=n%lap;
    unsigned lo=0,hi=p->count;
    while(hi-lo>1){
        unsigned mid=lo+(hi-lo)/2;
        if(p->prefix[mid]<=t)lo=mid;
        else hi=mid;
    }
    t-=p->prefix[lo];
    uint32_t x=p->word[lo];
    uint64_t r=(q*(p->count/PANELS)+lo/PANELS)*p->ell+(lo%PANELS)*p->ell/PANELS;
    while(t>=64){
        uint32_t y;
        unsigned cost=together(p,x,&y);
        if(cost>t)break;
        t-=cost;
        x=y;
        r+=64;
    }
    while(t>=price(s,x)){
        t-=price(s,x);
        x=stream_apply(s->row,s->width,x);
        ++r;
    }
    *rounds=r;
    *spent=n-t;
    if(!r)return replay(p,p->entry,t);
    uint32_t before=stream_apply(s->inverse,s->width,x);
    return replay(p,recover(p,before,r-1),t+price(s,before));
}

static Model model;

int start(const uint8_t *bytes,unsigned len) {
    release(&model);
    return prepare(&model,bytes,len);
}

uint64_t construct(uint64_t *details) {
    release(&model);
    uint64_t t=nanos();
    uint64_t lap=build(&model);
    uint64_t duration=nanos()-t;
    uint64_t out[]={model.s.width,model.setup,model.ell,model.count,model.rank,
                    model.bits,model.terms,lap,sizeof(model),model.s.seed};
    memcpy(details,out,sizeof out);
    return duration;
}

void blocks(uint64_t *costs,uint32_t *words) {
    memcpy(costs,model.prefix,(model.count+1)*sizeof(uint64_t));
    memcpy(words,model.word,(model.count+1)*sizeof(uint32_t));
}

uint64_t batch(unsigned count,const uint64_t *n,Id4State *states,uint64_t *rounds,uint64_t *spent) {
    uint64_t t=nanos();
    for(unsigned i=0;i<count;i++)states[i]=query(&model,n[i],&rounds[i],&spent[i]);
    return nanos()-t;
}

int compare_scalar(uint64_t seed, unsigned tests) {
    Stream *s=&model.s;
    for(unsigned i=0;i<tests;i++){
        seed=id4_mix64(seed+i+1);
        uint32_t x=(uint32_t)seed&(UINT32_MAX>>(32-s->width)),y;
        uint32_t a=together(&model,x,&y),b=0;
        for(unsigned j=0;j<64;j++){
            b+=price(s,x);
            x=stream_apply(s->row,s->width,x);
        }
        if(a!=b || x!=y)return 0;
    }
    return 1;
}

void dispose(void) {release(&model);}

static Id4JitModule old;

void bind_old(void) {
    assert(jit_compile_exact(&old,&model.rom));
    assert(jit_stream_bytes(&old)==0);
}

void unbind_old(void) {jit_free(&old);}

uint64_t old_stats(uint64_t *bytes) {
    *bytes=jit_stream_bytes(&old);
    return jit_stream_build_ns(&old);
}

uint64_t timed(int use_old,unsigned count,const uint64_t *n,Id4State *states) {
    uint64_t t=nanos(),r,d;
    if(use_old){
        for(unsigned i=0;i<count;i++) {
            states[i]=(Id4State){0};
            old.fn(&states[i],n[i]);
        }
    }else{
        for(unsigned i=0;i<count;i++)states[i]=query(&model,n[i],&r,&d);
    }
    return nanos()-t;
}

unsigned scalar(unsigned count,const uint64_t *n,Id4State *states) {
    Id4State st={0};
    uint64_t t=0;
    for(unsigned i=0;i<count;i++){
        assert(n[i]>=t);
        st=replay(&model,st,n[i]-t);
        states[i]=st;
        t=n[i];
    }
    return count;
}
