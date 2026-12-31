#ifndef ID4_COMPONENTS_H
#define ID4_COMPONENTS_H

enum { CP_RANK = 18, CP_LIMIT = 1 << CP_RANK };

typedef struct {
    uint32_t word, period;
} PeriodicPart;

typedef struct {
    uint32_t steady, period, base, span, blocks, reduce;
    uint32_t basis[CP_RANK];
    unsigned rank, tail, history, factors;
    uint64_t estimate;
    PeriodicPart part[WS_MAX];
} ComponentPlan;

static uint64_t cp_relation(const Stream *s) {
    uint32_t v[WS_MAX]={0}, x=s->seed;
    uint64_t tag[WS_MAX]={0};
    for (unsigned i=0;i<=s->width;++i) {
        uint32_t y=x;
        uint64_t u=UINT64_C(1)<<i;
        while (y) {
            unsigned j=__builtin_ctz(y);
            if (!v[j]) {
                v[j]=y;
                tag[j]=u;
                break;
            }
            y^=v[j];
            u^=tag[j];
        }
        if (!y) return u;
        x=stream_apply(s->row,s->width,x);
    }
    return 0;
}

static uint64_t cp_divide(uint64_t x, uint64_t p, uint64_t *remainder) {
    uint64_t q=0;
    unsigned d=__builtin_clzll(p);
    while (x && (unsigned)__builtin_clzll(x)<=d) {
        unsigned i=d-__builtin_clzll(x);
        q|=UINT64_C(1)<<i;
        x^=p<<i;
    }
    *remainder=x;
    return q;
}

static uint64_t cp_product(uint64_t x, uint64_t y, uint64_t p) {
    uint64_t z=0, top=UINT64_C(1)<<(63-__builtin_clzll(p));
    for (;y;y>>=1) {
        if (y&1) z^=x;
        x<<=1;
        if (x&top) x^=p;
    }
    return z;
}

static uint64_t cp_power(uint64_t x, uint64_t n, uint64_t p) {
    uint64_t y=1;
    for (;n;n>>=1) {
        if (n&1) y=cp_product(y,x,p);
        x=cp_product(x,x,p);
    }
    return y;
}

static uint32_t cp_order(uint64_t irreducible) {
    uint64_t x;
    cp_divide(2,irreducible,&x);
    uint32_t order=UINT32_MAX>>(__builtin_clzll(irreducible)-31), rest=order;
    for (uint32_t i=2;i<=rest/i;++i) if (!(rest%i)) {
        while (!(order%i) && cp_power(x,order/i,irreducible)==1) order/=i;
        do rest/=i; while (!(rest%i));
    }
    if (rest>1 && cp_power(x,order/rest,irreducible)==1) order/=rest;
    return order;
}

static uint32_t cp_jump(const Stream *s, uint32_t x, uint32_t n) {
    Stream t=*s;
    t.seed=x;
    return stream_advance(&t,n);
}

static bool cp_factors(ComponentPlan *p, const Stream *s) {
    uint64_t full=cp_relation(s);
    if (!full) return false;
    p->tail=__builtin_ctzll(full);
    full>>=p->tail;
    p->steady=stream_advance(s,p->tail);
    uint64_t rem=full;
    uint32_t sum=0;
    p->period=1;
    for (uint64_t f=3;rem!=1;f+=2) {
        unsigned degree=63-__builtin_clzll(f);
        if (degree*2>63U-__builtin_clzll(rem)) {
            f=rem;
            degree=63-__builtin_clzll(f);
        }
        uint64_t r, q=cp_divide(rem,f,&r);
        if (r) continue;
        uint64_t primary=1;
        unsigned exponent=0;
        do {
            uint64_t u=0;
            for (uint64_t a=f;a;a&=a-1) u^=primary<<__builtin_ctzll(a);
            primary=u;
            ++exponent;
            rem=q;
            q=cp_divide(rem,f,&r);
        } while (!r);
        uint64_t cofactor=cp_divide(full,primary,&r);
        if (r) return false;
        cp_divide(cofactor,primary,&r);
        uint64_t units=((UINT64_C(1)<<degree)-1)<<(degree*(exponent-1));
        uint64_t inverse=cp_power(r,units-1,primary);
        if (cp_product(inverse,r,primary)!=1) return false;
        uint64_t projector=cp_product(cofactor,inverse,full);
        uint32_t word=0, term=p->steady;
        for (;projector;projector>>=1) {
            if (projector&1) word^=term;
            term=stream_apply(s->row,s->width,term);
        }
        uint64_t order=cp_order(f);
        for (unsigned i=1;i<exponent;i*=2) order*=2;
        if (order>UINT32_MAX || !word || cp_jump(s,word,(uint32_t)order)!=word) return false;
        uint32_t a=p->period,b=(uint32_t)order;
        while (b) { uint32_t t=a%b; a=b; b=t; }
        uint64_t period=(p->period/a)*order;
        if (period>UINT32_MAX) return false;
        p->period=(uint32_t)period;
        sum^=word;
        p->part[p->factors++]=(PeriodicPart){word,(uint32_t)order};
    }
    if (sum!=p->steady || cp_jump(s,sum,p->period)!=sum) return false;
    uint32_t rest=p->period;
    for (uint32_t i=2;i<=rest/i;++i) if (!(rest%i)) {
        if (cp_jump(s,sum,p->period/i)==sum) return false;
        do rest/=i; while (!(rest%i));
    }
    return rest==1 || cp_jump(s,sum,p->period/rest)!=sum;
}

static bool cp_history(ComponentPlan *p, const Stream *s) {
    if (!s->n_hold) return true;
    p->history=1+s->width+s->width*(s->width-1)/2;
    for (unsigned j=0;j<s->n_hold;++j) {
        const StreamHold *h=s->hold+j;
        unsigned size=1U<<__builtin_popcount(h->domain);
        uint64_t seen=0;
        uint32_t x=p->steady;
        for (unsigned k=0;k<p->history;++k) {
            seen|=UINT64_C(1)<<stream_gather(x,h->domain);
            x=stream_apply(s->row,s->width,x);
        }
        bool ok=false;
        for (unsigned mask=1;mask<size && !ok;++mask) if (__builtin_popcount(mask)<=2)
            for (unsigned b=0;b<=mask && !ok;++b) if (!(b&~mask)) {
                uint64_t cube=0;
                for (unsigned k=0;k<size;++k)
                    if ((k&mask)==b) cube|=UINT64_C(1)<<k;
                if (!(cube&~h->reset) && (cube&seen)) ok=true;
            }
        if (!ok) return false;
    }
    return true;
}

static void cp_span(ComponentPlan *p, const Stream *s, unsigned m, unsigned terms) {
    unsigned n=p->period/m;
    if (n>CP_LIMIT || m>CP_LIMIT || (n==1 && m>1024)) return;
    uint32_t origin=0;
    for (unsigned j=0;j<p->factors;++j)
        if (!(m%p->part[j].period)) origin^=p->part[j].word;
    uint32_t op[WS_MAX], a[WS_MAX], temp[WS_MAX];
    for (unsigned j=0;j<s->width;++j) {
        op[j]=UINT32_C(1)<<j;
        a[j]=s->row[j];
    }
    size_t bytes=s->width*sizeof(uint32_t);
    for (unsigned u=m;u;u>>=1) {
        if (u&1) for (unsigned j=0;j<s->width;++j) op[j]=stream_combine(a,op[j]);
        for (unsigned j=0;j<s->width;++j) temp[j]=stream_combine(a,a[j]);
        memcpy(a,temp,bytes);
    }
    if (stream_apply(op,s->width,origin)!=origin) return;
    uint32_t piv[WS_MAX]={0}, tag[WS_MAX]={0}, basis[CP_RANK], x=p->steady^origin;
    for (unsigned r=0;r<=CP_RANK;++r) {
        uint32_t y=x, u=1U<<r;
        while (y) {
            unsigned j=__builtin_ctz(y);
            if (!piv[j]) {
                piv[j]=y;
                tag[j]=u;
                break;
            }
            y^=piv[j];
            u^=tag[j];
        }
        if (!y) {
            uint64_t score=(uint64_t)m*(r+1)*(terms+1)+(uint64_t)n*(r+2)+(r<<r);
            if (!p->estimate || score<p->estimate) {
                p->estimate=score;
                p->rank=r;
                p->reduce=u^(1U<<r);
                p->base=origin;
                p->span=m;
                p->blocks=n;
                memcpy(p->basis,basis,r*sizeof *basis);
            }
            return;
        }
        if (r==CP_RANK) break;
        basis[r]=x;
        x=stream_apply(op,s->width,x);
    }
}

static bool cp_plan(ComponentPlan *p, const Stream *s, int32_t *coeff) {
    memset(p,0,sizeof *p);
    if (!cp_factors(p,s) || !cp_history(p,s)) return false;
    unsigned terms=stream_spectrum(s,coeff);
    for (unsigned i=1;i<=p->period/i;++i) if (!(p->period%i)) {
        cp_span(p,s,i,terms);
        unsigned u=p->period/i;
        if (u!=i && u<=CP_LIMIT) cp_span(p,s,u,terms);
    }
    return p->estimate!=0;
}

static void cp_data(FILE *fp, const ComponentPlan *p, const Stream *s, const int32_t *coeff) {
    unsigned size=1U<<__builtin_popcount(s->domain);
    unsigned slots=2, min=s->limit;
    while (slots<p->blocks*2) slots*=2;
    fputs("#include <stdatomic.h>\n#include <pthread.h>\n#include <time.h>\n#include <stdlib.h>\n",fp);
    fprintf(fp,"enum {CP_R=%u,CP_N=%u,CP_M=%u,CP_SIZE=%u,CP_HASH=%u,CP_BINS=%u,CP_LIMIT=%u,CP_WIDTH=%u,CP_KEEP=%u};\n",
            p->rank,p->blocks,p->span,size,slots,1U<<p->rank,s->limit,s->width,(p->history+1)*s->limit);
    fprintf(fp,"static const uint32_t cp_period=%uU,cp_origin=0x%xU,cp_reduction=0x%xU,cp_first=0x%xU;\n",
            p->period,p->base,p->reduce,p->steady);
    fprintf(fp,"static const uint32_t cp_basis[CP_R+1]={");
    for (unsigned j=0;j<p->rank;++j) fprintf(fp,"0x%xU,",p->basis[j]);
    fprintf(fp,"0};\nstatic const int cp_bias=%d;\n",coeff[0]);
    fputs("static const struct {uint32_t mask;int scale;} cp_terms[]={",fp);
    for (unsigned j=1;j<size;++j)
        if (coeff[j]) fprintf(fp,"{0x%xU,%d},",(uint32_t)stream_expand(j,s->domain),coeff[j]);
    fputs("{0,0}};\n",fp);
    stream_matrix(fp,"cp_step",s->row,s->width);
    fputs("static inline unsigned cp_price(uint32_t x){static const uint16_t cost[]={",fp);
    for (unsigned j=0;j<size;++j) {
        fprintf(fp,"%u,",s->cost[j]);
        if (s->cost[j]<min) min=s->cost[j];
    }
    fputs("};return cost[",fp);
    stream_bits(fp,"x",s->domain,false);
    fputs("];}\n",fp);
    fprintf(fp,"static const unsigned cp_min=%u;static const uint64_t cp_estimate=%"PRIu64"ULL;\n",min,p->estimate);
    fprintf(fp,"const uint32_t id4_component_plan[]={%uU,%uU,%uU,%uU,%uU,%uU",p->period,p->tail,p->rank,p->span,p->blocks,p->factors);
    for (unsigned j=0;j<p->factors;++j)
        fprintf(fp,",%uU,%uU",p->part[j].word,p->part[j].period);
    fputs("};\n",fp);
}

static void cp_builder(FILE *fp) {
    WS_CODE(
        static uint64_t cp_prefix[CP_N+1];
        static uint32_t cp_words[CP_N],cp_slots[CP_HASH];
        static pthread_once_t cp_once=PTHREAD_ONCE_INIT;
        static unsigned cp_find(uint32_t x){
            uint32_t v=x*2654435761U;
            unsigned k=(v^(v>>16))&(CP_HASH-1);
            while(cp_slots[k] && cp_words[cp_slots[k]-1]!=x) k=(k+1)&(CP_HASH-1);
            return k;
        }
        static uint64_t cp_now(void){
            struct timespec t;
            if(clock_gettime(CLOCK_MONOTONIC,&t))return 0;
            return (uint64_t)t.tv_sec*1000000000ULL+t.tv_nsec;
        }
        static int cp_transform(int64_t *hist){
            uint32_t y=cp_origin, b[CP_R+1]={0};
            for(unsigned k=0;k<CP_R;++k)b[k]=cp_basis[k];
            for(unsigned i=0;i<CP_M;++i){
                for(unsigned j=0;cp_terms[j].mask;++j){
                    uint32_t mask=cp_terms[j].mask;
                    int weight=cp_terms[j].scale;
                    unsigned u=0;
                    for(unsigned k=0;k<CP_R;++k)
                        u|=(unsigned)__builtin_parity(mask&b[k])<<k;
                    hist[u]+=__builtin_parity(mask&y)?-weight:weight;
                }
                y=cp_step(y);
                for(unsigned k=0;k<CP_R;++k)b[k]=cp_step(b[k]);
            }
            if(y!=cp_origin)return 0;
            for(unsigned i=0;i<CP_R;++i){
                uint32_t next=0;
                if(i+1<CP_R)next=cp_basis[i+1];
                else for(unsigned m=cp_reduction;m;m&=m-1)next^=cp_basis[__builtin_ctz(m)];
                if(b[i]!=next)return 0;
            }
            for(unsigned bit=1;bit<CP_BINS;bit*=2)
                for(unsigned j=0;j<CP_BINS;j+=bit*2)for(unsigned k=j;k<j+bit;++k){
                    int64_t u=hist[k],v=hist[k+bit];
                    hist[k]=u+v;
                    hist[k+bit]=u-v;
                }
            return 1;
        }
    );
    WS_CODE(
        static void cp_build(void){
            uint64_t begin=cp_now();
            int64_t *hist=calloc(CP_BINS,sizeof *hist);
            if(!hist)return;
            if(!cp_transform(hist)){free(hist);return;}
            unsigned h=CP_R!=0;
            for(unsigned j=0;j<CP_N;++j){
                int64_t value=(int64_t)CP_M*cp_bias+hist[h];
                if(value<=0 || value%CP_SIZE || value/CP_SIZE>(int64_t)CP_M*CP_LIMIT){
                    free(hist);
                    return;
                }
                uint32_t x=cp_origin;
                for(unsigned m=h;m;m&=m-1)x^=cp_basis[__builtin_ctz(m)];
                unsigned k=cp_find(x);
                if(cp_slots[k] || (!j && x!=cp_first)){free(hist);return;}
                cp_words[j]=x;
                cp_slots[k]=j+1;
                cp_prefix[j+1]=cp_prefix[j]+(uint64_t)(value/CP_SIZE);
                h<<=1;
                if(h>=CP_BINS)h^=CP_BINS|cp_reduction;
            }
            free(hist);
            if(h!=(CP_R!=0) || (uint64_t)CP_N*CP_M!=cp_period)return;
            uint64_t end=cp_now();
            atomic_store(&id4_stream_build_ns,end>=begin?end-begin:0);
            atomic_store(&id4_stream_kind,3);
            atomic_store(&id4_stream_bytes,sizeof cp_prefix+sizeof cp_words+sizeof cp_slots);
        }
    );
}

static void cp_query(FILE *fp, unsigned pc, const Stream *s) {
    fprintf(fp,"static uint64_t region_%u(Id4State *st,uint64_t cycles){\n",pc);
    fputs("uint32_t x=",fp);
    stream_bits(fp,"st->ram",s->core,false);
    fputs(";\n",fp);
    WS_CODE(
        if(!x){
            unsigned p=cp_price(0);
            uint64_t n=(cycles-CP_LIMIT)/p;
            id4_exact_rounds+=n;
            id4_exact_cycles+=n*p;
            return cp_plain(st,cycles-n*p);
        }
        if(cycles<=CP_KEEP)return cp_plain(st,cycles);
        if(!atomic_load(&id4_stream_bytes)){
            if(!ws_want(cycles,cp_min,cp_estimate))return cp_plain(st,cycles);
            pthread_once(&cp_once,cp_build);
            if(!atomic_load(&id4_stream_bytes))return cp_plain(st,cycles);
        }
        uint64_t rem=cycles-CP_KEEP;
        unsigned first=0,j;
        for(;;){
            unsigned slot=cp_slots[cp_find(x)];
            if(slot){j=slot-1;break;}
            unsigned price=cp_price(x);
            if(first>=CP_M+CP_WIDTH || rem<price)return cp_plain(st,cycles);
            rem-=price;
            x=cp_step(x);
            ++first;
            ++id4_stream_probes;
        }
        uint64_t edge=cycles-CP_KEEP-rem;
        uint64_t lap=cp_prefix[CP_N],q=rem/lap,t=rem%lap;
        uint64_t n=q*cp_period;
        t+=cp_prefix[j];
        uint64_t advance=0;
        if(t>=lap){t-=lap;advance=cp_period;}
        unsigned lo=0,hi=CP_N;
        while(lo+1<hi){
            unsigned mid=lo+(hi-lo)/2;
            if(cp_prefix[mid]<=t)lo=mid;
            else hi=mid;
        }
        x=cp_words[lo];
        n+=first+(advance+(uint64_t)lo*CP_M-(uint64_t)j*CP_M);
        rem=t-cp_prefix[lo];
        uint64_t after=rem;
        unsigned steps=0;
        for(;;){
            unsigned price=cp_price(x);
            if(rem<price)break;
            rem-=price;
            x=cp_step(x);
            ++steps;
        }
        id4_exact_rounds+=n+steps;
        id4_exact_cycles+=cycles-CP_KEEP-rem;
        id4_stride_edge_rounds+=first+steps;
        id4_stride_edge_cycles+=edge+after-rem;
    );
    fprintf(fp,"st->ram=(st->ram&~0x%"PRIx64"ULL)|",s->core);
    stream_bits(fp,"x",s->core,true);
    fputs(";return cp_plain(st,rem+CP_KEEP);}\n",fp);
}

static bool stream_components(FILE *fp, unsigned pc, const Flow *g, const Wiring *out, const Id4Rom *rom) {
    Stream s={0};
    ComponentPlan p;
    int32_t coeff[1U<<WS_INPUTS];
    if (!stream_extract(&s,g,out,rom,pc) || !cp_plan(&p,&s,coeff)) return false;
    fprintf(fp,"#define region_%u cp_plain\n",pc);
    emit_kernel(fp,pc,&g->region,&g->logic,out,g);
    fprintf(fp,"#undef region_%u\n",pc);
    cp_data(fp,&p,&s,coeff);
    cp_builder(fp);
    cp_query(fp,pc,&s);
    fprintf(fp,"const char id4_plan_%u[]=\"component\";\n",pc);
    return true;
}

#endif
