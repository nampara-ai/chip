#include "layer4/jit_compiler.c"
#include <assert.h>

static uint32_t step(const Stream *s,uint32_t x) {
    uint32_t v=0;
    for (unsigned i=0;i<s->width;++i)
        for (unsigned k=0;k<s->width;++k)
            if ((x&s->row[i])>>k&1) v^=1U<<i;
    return v;
}

static unsigned cases,transient,checks;
static void check(Stream *s) {
    ComponentPlan p;
    int32_t coeff[1U<<WS_INPUTS];
    assert(cp_plan(&p,s,coeff));
    unsigned first[16]={0},x=s->seed,t=0;
    while (!first[x]) {
        first[x]=++t;
        x=step(s,x);
    }
    assert(p.steady==x && p.tail==first[x]-1 && p.period==t-p.tail);
    unsigned sum=0;
    for (unsigned i=0;i<p.factors;++i) {
        unsigned a=p.part[i].word,b=a,d=0;
        do { b=step(s,b); ++d; assert(d<=p.period); } while (a!=b);
        assert(d==p.part[i].period);
        sum^=a;
    }
    assert(sum==x && p.span*p.blocks==p.period);
    for (unsigned d=1;d<=p.period;++d) if (!(p.period%d)) {
        p.estimate=0;
        cp_span(&p,s,d,3);
        assert(p.estimate && p.span==d && p.blocks==p.period/d);
        unsigned h=p.rank!=0;
        for (unsigned j=0;j<p.blocks;++j) {
            unsigned y=p.base;
            for (unsigned i=0;i<p.rank;++i) if ((h>>i)&1) y^=p.basis[i];
            assert(y==x);
            h*=2;
            if ((h>>p.rank)&1) h^=(1U<<p.rank)|p.reduce;
            for (unsigned i=0;i<p.span;++i) x=step(s,x);
            ++checks;
        }
        assert(h==(p.rank!=0) && x==p.steady);
    }
    ++cases;
    transient+=p.tail!=0;
}

int main(void) {
    Stream s={.domain=3,.limit=8,.cost={2,3,4,7}};
    for (s.width=2;s.width<=4;++s.width) {
        unsigned size=1U<<s.width;
        for (unsigned matrix=0;matrix<(1U<<(s.width*s.width));++matrix) {
            for (unsigned i=0;i<s.width;++i) s.row[i]=(matrix>>(i*s.width))&(size-1);
            for (s.seed=0;s.seed<size;++s.seed) check(&s);
        }
    }
    s=(Stream){.width=4,.seed=1,.domain=1,.row={8,1,2,4},.n_hold=1,
        .hold={{.domain=3,.reset=2,.value=2}},.cost={1,2},.limit=2};
    int32_t coeff[1U<<WS_INPUTS];
    ComponentPlan p;
    assert(cp_plan(&p,&s,coeff) && p.history==11);
    s.hold[0].reset=8;
    assert(!cp_plan(&p,&s,coeff));
    s=(Stream){.width=32,.seed=1,.domain=3,.limit=256,.cost={2,253,255,256}};
    for (unsigned j=0;j<32;++j) s.row[j]=1U<<((j+31)%32);
    assert(cp_plan(&p,&s,coeff) && p.period==32 && p.factors==1);
    s.row[0]=0;
    assert(cp_plan(&p,&s,coeff) && p.period==1 && p.tail==32 && p.steady==0);
    printf("cases %u with_transients %u block_starts %u witness_controls 2 width_controls 2\n",cases,transient,checks);
}
