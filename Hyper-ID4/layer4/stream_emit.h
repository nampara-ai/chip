#ifndef ID4_STREAM_EMIT_H
#define ID4_STREAM_EMIT_H

#define WS_CODE(...) fputs(#__VA_ARGS__ "\n",fp)

static void stream_policy(FILE *fp) {
    fputs("#include <stdatomic.h>\n",fp);
    WS_CODE(
        _Atomic uint64_t id4_stream_kind, id4_expected_queries=1;
        static _Atomic uint64_t ws_prior;
        static inline int ws_want(uint64_t cycles,unsigned price,uint64_t build_equivalent){
            uint64_t work=cycles/price;
            if(!work)return 0;
            uint64_t prior=atomic_load(&ws_prior);
            while(prior<build_equivalent){
                uint64_t left=build_equivalent-prior;
                uint64_t next=work>=left?build_equivalent:prior+work;
                if(atomic_compare_exchange_weak(&ws_prior,&prior,next)){
                    uint64_t reuse=atomic_load(&id4_expected_queries);
                    return work>=left || reuse>(left-1)/work;
                }
            }
            return 1;
        }
    );
}

static void stream_bits(FILE *fp, const char *var, uint64_t mask, bool scatter) {
    fputs("(0ULL",fp);
    unsigned offset=0;
    while (mask) {
        unsigned i=(unsigned)__builtin_ctzll(mask), len=1;
        while (i+len<64 && ((mask>>(i+len))&1)) ++len;
        uint64_t run=UINT64_MAX>>(64-len);
        fprintf(fp," | ((((uint64_t)%s >> %u)&0x%"PRIx64"ULL)<<%u)",var,
                scatter?offset:i,run,scatter?i:offset);
        offset+=len;
        mask^=run<<i;
    }
    fputs(")",fp);
}

static void stream_matrix(FILE *fp, const char *name, const uint32_t *rows, unsigned n) {
    uint32_t mask[63]={0};
    for (unsigned i=0;i<n;++i)
        for (uint32_t r=rows[i];r;r&=r-1)
            mask[31+i-__builtin_ctz(r)] |= UINT32_C(1)<<i;
    fprintf(fp,"static inline uint32_t %s(uint32_t x){return 0U",name);
    for (int i=-31;i<=31;++i) if (mask[31+i])
        fprintf(fp," ^ ((x %s %d)&0x%xU)",i<0?">>":"<<",abs(i),mask[31+i]);
    fputs(";}\n",fp);
}

static void stream_prices(FILE *fp, const Stream *s, const Flow *g) {
    const Logic *l=&g->logic;
    fprintf(fp,"static inline unsigned ws_price(uint32_t x){static const uint16_t price[]={");
    for (unsigned i=0;i<(1U<<__builtin_popcount(s->domain));++i) fprintf(fp,"%u,",s->cost[i]);
    fputs("};return price[",fp);
    stream_bits(fp,"x",s->domain,false);
    fputs("];}\n",fp);
    bool used[MAX_GATES]={false};
    for (unsigned i=INPUT_BASE;i<l->next;++i) used[i]=g->weight[i]!=0;
    for (unsigned j=l->next;j>FIRST_GATE;) {
        --j;
        if (used[j]) used[l->g[j].a]=used[l->g[j].b]=true;
    }
    fputs("static inline unsigned ws_price64(uint64_t a,uint64_t b){\n",fp);
    for (unsigned i=0;i<64;++i) if (used[INPUT_BASE+i]) {
        unsigned index=__builtin_popcountll(s->core&((UINT64_C(1)<<i)-1));
        fprintf(fp,"const uint64_t w%u=0ULL",INPUT_BASE+i);
        for (uint32_t r=s->decode[index];r;r&=r-1) {
            unsigned k=__builtin_ctz(r);
            if (k) fprintf(fp," ^ ((a>>%u)|(b<<%u))",k,64-k);
            else fputs(" ^ a",fp);
        }
        fputs(";\n",fp);
    }
    for (unsigned j=0;j<2;++j)
        if (used[j]) fprintf(fp,"const uint64_t w%u=%s;\n",j,j?"~0ULL":"0ULL");
    for (unsigned j=FIRST_GATE;j<l->next;j++) if (used[j]) {
        Gate t=l->g[j];
        fprintf(fp,"const uint64_t w%u=w%u %c w%u;\n",j,t.a,t.op,t.b);
    }
    fprintf(fp,"return %d",64*g->weight[1]);
    for (unsigned j=INPUT_BASE;j<l->next;j++) if (g->weight[j])
        fprintf(fp," %+d*__builtin_popcountll(w%u)",g->weight[j],j);
    fputs(";}\n",fp);
}

static void stream_restore(FILE *fp, const Stream *s) {
    fputs("static void ws_restore(Id4State *st,uint32_t y,uint64_t rounds){\n",fp);
    if (s->n_hold) {
        fprintf(fp,"uint64_t todo=0x%"PRIx64"ULL;uint32_t x=y;\n",UINT64_MAX>>(64-s->n_hold));
        WS_CODE(
            while(todo && rounds){
                --rounds;
                x=ws_prev(x);
                ++id4_stream_history;
        );
        for (unsigned i=0;i<s->n_hold;++i) {
            const StreamHold *h=s->hold+i;
            const char *field=h->field<REG_BASE?"ram":h->field<FLAG_BASE?"regs":"flags";
            unsigned k=h->field<REG_BASE?h->field:h->field<FLAG_BASE?h->field-REG_BASE:h->field-FLAG_BASE;
            fprintf(fp,"if(todo&(1ULL<<%u)){unsigned idx=",i);
            stream_bits(fp,"x",h->domain,false);
            fprintf(fp,";if((0x%"PRIx64"ULL>>idx)&1){todo^=1ULL<<%u;"
                       "st->%s=(st->%s&~(1ULL<<%u))|(((0x%"PRIx64"ULL>>idx)&1)<<%u);}}\n",
                    h->reset,i,field,field,k,h->value,k);
        }
        fputs("if(!x)break;}\n",fp);
    }
    fprintf(fp,"st->ram=(st->ram&~0x%"PRIx64"ULL)|",s->core);
    stream_bits(fp,"y",s->core,true);
    fputs(";}\n",fp);
}

#include "subspace.h"

static void stream_declare(FILE *fp, const Stream *s, bool split, unsigned terms) {
    unsigned d=s->width/2;
    unsigned log=split && d<WS_LOG ? d : WS_LOG;
    unsigned panels=split ? 1U<<(d-log) : 1;
    unsigned slots=split ? (2U<<d)*panels : 2U<<(s->width-log);
    unsigned count=split ? slots/2-panels : slots/2;
    uint64_t build=split ? (uint64_t)count*(8*d+48)+((1ULL<<d)+1)*(s->width+terms*4)
                         : (1ULL<<s->width)/2;
    fputs("#include <time.h>\n#include <stdlib.h>\n#include <pthread.h>\n#include <stdatomic.h>\n",fp);
    fprintf(fp,"enum {WS_N=%u,WS_K=%u,WS_COUNT=%u,WS_LIMIT=%u,WS_OBS=%u,"
               "WS_SLOTS=%u,WS_PANELS=%u,WS_SPLIT=%u,WS_LOG_PRICE=%u};\n",
            s->width,1U<<log,count,s->limit,s->observer,slots,panels,(unsigned)split,WS_LOG);
    fprintf(fp,"static const uint64_t ws_work=%" PRIu64 "ULL;\n",build);
    fprintf(fp,"static const uint32_t ws_seed=0x%xU,ws_period=0x%xU,ws_stride=%u;\n",
            s->seed,UINT32_MAX>>(32-s->width),s->stride);
    WS_CODE(
        typedef struct {uint32_t x;int32_t delta;} WsPoint;
        typedef struct {uint64_t a,b;uint32_t next;} WsGroup;
        static WsPoint ws_points[WS_COUNT];
        static uint32_t ws_slots[WS_SLOTS];
        static WsGroup ws_table[(WS_N+7)/8][256];
        static uint64_t ws_lap;
        static int64_t ws_min,ws_max;
        static pthread_once_t ws_once=PTHREAD_ONCE_INIT;
    );
    stream_matrix(fp,"ws_step",s->row,s->width);
    stream_matrix(fp,"ws_prev",s->inverse,s->width);
    stream_matrix(fp,"ws_decode",s->decode,s->width);
    fputs("static inline uint64_t ws_roll(const uint64_t *w,unsigned j){return 0ULL",fp);
    for (uint32_t m=s->taps;m;m&=m-1)
        fprintf(fp," ^ w[(j+%u)%%WS_N]",__builtin_ctz(m));
    fputs(";}\n",fp);
    WS_CODE(
        static uint64_t ws_generate(uint32_t *x){
            uint64_t a=0;
            for(unsigned k=0;k<64;k++){
                a|=(uint64_t)((*x>>WS_OBS)&1)<<k;
                *x=ws_step(*x);
            }
            return a;
        }
        static __attribute__((constructor)) void ws_init(void){
            for(unsigned i=0;i<WS_N;i++){
                uint32_t x=1U<<i;
                uint64_t a=ws_generate(&x);
                uint32_t next=x;
                uint64_t b=ws_generate(&x);
                for(unsigned k=0;k<256;k++) if((k>>(i%8))&1){
                    WsGroup *q=&ws_table[i/8][k];
                    q->a^=a; q->b^=b; q->next^=next;
                }
            }
        }
        static inline WsGroup ws_chunk(uint32_t x){
            WsGroup r={0};
            for(unsigned k=0;k<(WS_N+7)/8;k++,x>>=8){
                const WsGroup *q=&ws_table[k][x&255];
                r.a^=q->a; r.b^=q->b; r.next^=q->next;
            }
            return r;
        }
        static unsigned ws_slot(uint32_t x){
            uint32_t z=x*2654435761U;
            return (z^(z>>16))&(WS_SLOTS-1);
        }
        static unsigned ws_find(uint32_t x){
            unsigned k=ws_slot(x);
            while(ws_slots[k] && ws_points[ws_slots[k]-1].x!=x) k=(k+1)&(WS_SLOTS-1);
            return k;
        }
        static uint64_t ws_round(unsigned j){
            return (uint64_t)j*WS_K+WS_SPLIT*(j/WS_PANELS);
        }
        static uint64_t ws_nominal(unsigned j){
            return (ws_round(j)*ws_stride)>>WS_LOG_PRICE;
        }
        static uint64_t ws_time(unsigned j){
            return ws_nominal(j)+ws_points[j].delta;
        }
        static uint64_t ws_ns(void){
            struct timespec t;
            if(clock_gettime(CLOCK_MONOTONIC,&t))return 0;
            return (uint64_t)t.tv_sec*1000000000ULL+t.tv_nsec;
        }
    );
}

static void stream_sweep(FILE *fp) {
    WS_CODE(
        static void ws_build(void){
            uint64_t start=ws_ns(),w[WS_N],total=0;
            uint32_t x=ws_seed;
            unsigned j=0;
            for(unsigned k=0;k<WS_N;k++)w[k]=ws_generate(&x);
            for(unsigned block=0;block<WS_COUNT;block++){
                int64_t delta=(int64_t)total-(int64_t)block*ws_stride;
                if(delta<INT32_MIN || delta>INT32_MAX)return;
                x=ws_decode((uint32_t)w[j]);
                if(!x || (!block && x!=ws_seed))return;
                unsigned k=ws_find(x);
                if(ws_slots[k])return;
                ws_points[block]=(WsPoint){x,(int32_t)delta};
                ws_slots[k]=block+1;
                if(delta<ws_min)ws_min=delta;
                if(delta>ws_max)ws_max=delta;
                for(unsigned i=0;i<WS_K/64;i++){
                    unsigned next=(j+1)%WS_N;
                    total+=ws_price64(w[j],w[next]);
                    w[j]=ws_roll(w,j);
                    j=next;
                }
            }
            if(ws_decode((uint32_t)w[j])!=ws_step(ws_seed))return;
            ws_lap=total-ws_price(ws_seed);
            if(ws_lap!=(uint64_t)WS_COUNT*ws_stride-ws_price(0))return;
            uint64_t end=ws_ns();
            atomic_store(&id4_stream_build_ns,end>=start?end-start:0);
            atomic_store(&id4_stream_kind,1);
            atomic_store(&id4_stream_bytes,sizeof ws_points+sizeof ws_slots);
        }
    );
}

static void stream_index(FILE *fp) {
    WS_CODE(
        static unsigned ws_block(uint64_t t){
            if(ws_max-ws_min<ws_nominal(1)){
                uint64_t approx=((t-ws_min)<<WS_LOG_PRICE)/ws_stride;
                if(WS_SPLIT)approx-=approx/(WS_K*WS_PANELS+1);
                uint64_t k=approx/WS_K;
                unsigned j=k>=WS_COUNT?WS_COUNT-1:(unsigned)k;
                if(j && ws_time(j)>t)--j;
                if(ws_time(j)<=t && (j+1==WS_COUNT || ws_time(j+1)>t))return j;
            }
            unsigned a=0,b=WS_COUNT;
            while(a+1<b){
                unsigned m=(a+b)/2;
                if(ws_time(m)>t)b=m;
                else a=m;
            }
            return a;
        }
        static inline void ws_locate(uint32_t *word,uint64_t *left,uint64_t *rounds,
                                     uint64_t *edges,uint64_t *edge_cost){
            uint32_t x=*word;
            uint64_t first=0,charge=0;
            unsigned j=0;
            if(x!=ws_seed){
                for(;;){
                    unsigned slot=ws_slots[ws_find(x)];
                    if(slot){j=slot-1;break;}
                    unsigned p=ws_price(x);
                    x=ws_step(x);
                    ++id4_stream_probes;
                    ++first;
                    charge+=p;
                    if(charge+ws_price(x)>*left || first>=WS_K+WS_SPLIT)return;
                }
            }
            uint64_t t=*left-charge;
            uint64_t q=t/ws_lap;
            t=t%ws_lap+ws_time(j);
            if(t>=ws_lap){t-=ws_lap;++q;}
            unsigned k=ws_block(t);
            if(t-ws_time(k)<ws_price(ws_points[k].x)){
                if(!k){--q;t+=ws_lap;k=WS_COUNT;}
                --k;
            }
            *word=ws_points[k].x;
            *left=t-ws_time(k);
            *rounds=first+q*ws_period+ws_round(k)-ws_round(j);
            *edges=first;
            *edge_cost=charge;
        }
    );
}

static void stream_query(FILE *fp, unsigned pc, const Stream *s) {
    fprintf(fp,"static uint64_t region_%u(Id4State *st,uint64_t cycles){\n",pc);
    fputs("if(cycles<4096)return ws_plain(st,cycles);\nuint32_t x=",fp);
    stream_bits(fp,"st->ram",s->core,false);
    fputs(";\n",fp);
    WS_CODE(
        uint64_t n=0,left=cycles,edges=0,edge_cost=0;
        if(!x){
            unsigned p=ws_price(0);
            n=cycles/p-1;
            left-=n*p;
        }else{
            if(!atomic_load(&id4_stream_bytes) && cycles>(uint64_t)WS_K*(ws_stride>>WS_LOG_PRICE) &&
               ws_want(cycles,ws_stride>>WS_LOG_PRICE,ws_work)){
                pthread_once(&ws_once,ws_build);
                if(!atomic_load(&id4_stream_bytes))return ws_plain(st,cycles);
            }
            if(atomic_load(&id4_stream_bytes)){
                ws_locate(&x,&left,&n,&edges,&edge_cost);
            }
            uint64_t begin=left,prior=n;
            while(left>=64+WS_LIMIT){
                WsGroup q=ws_chunk(x);
                unsigned price=ws_price64(q.a,q.b);
                if(price+WS_LIMIT>left)break;
                x=q.next;
                left-=price;
                n+=64;
            }
            unsigned p=ws_price(x);
            for(;;){
                uint32_t y=ws_step(x);
                unsigned next=ws_price(y);
                if(left<p+next)break;
                left-=p;
                ++n;
                x=y;
                p=next;
            }
            edges+=n-prior;
            edge_cost+=begin-left;
        }
        ws_restore(st,x,n);
        id4_exact_rounds+=n;
        id4_exact_cycles+=cycles-left;
        id4_stride_edge_rounds+=edges;
        id4_stride_edge_cycles+=edge_cost;
        return left;
    );
    fputs("}\n",fp);
}

#include "components.h"

static bool emit_stream(FILE *fp, unsigned pc, const Flow *g, const Wiring *out, const Id4Rom *rom) {
    Stream s={0};
    if (!stream_certify(&s,g,out,rom,pc)) return stream_components(fp,pc,g,out,rom);
    fprintf(fp,"#define region_%u ws_plain\n",pc);
    emit_kernel(fp,pc,&g->region,&g->logic,out,g);
    fprintf(fp,"#undef region_%u\n",pc);
    uint32_t basis[WS_MAX/2],feedback=0;
    int32_t spectrum[1U<<WS_INPUTS];
    unsigned terms=stream_spectrum(&s,spectrum);
    bool split=!(s.width&1U) && stream_span(&s,basis,&feedback);
    stream_declare(fp,&s,split,terms);
    stream_prices(fp,&s,g);
    stream_restore(fp,&s);
    if (split) stream_transform(fp,&s,basis,feedback,spectrum);
    else stream_sweep(fp);
    stream_index(fp);
    stream_query(fp,pc,&s);
    fprintf(fp,"const char id4_plan_%u[]=\"%s\";\n",pc,split?"subspace":"stream");
    return true;
}

#undef WS_CODE
#endif
