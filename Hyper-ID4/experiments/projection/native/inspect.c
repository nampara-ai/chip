#define main bench_entry
#include "test.c"
#undef main

static void compare(DispatchPolicy policy,uint64_t cap){
    Dispatch *d=base(&separate,policy);
    uint64_t steps=0,replays=0,folds=0,queries=0,maximum=0;
    unsigned slowest=0;
    uint64_t start=now();
    for(unsigned k=0;k<BATCH;k++){
        Answer *a=results+k;
        initialize(a,samples[k]);
        Receipt r;
        CHECK(dispatch_run(d,a->p,N,BEATS*27,cap,&r));
        CHECK(!r.saturated);
        a->elapsed=r.elapsed;
        a->routed=r.routed;
        a->signals=r.signals;
        uint64_t cost=r.scalar+r.native+r.certified;
        if(cost>maximum){maximum=cost;slowest=k;}
        steps+=cost;
        replays+=r.replays;
        queries+=r.queries;
        folds+=r.folded;
    }
    uint64_t end=now();
    for(unsigned k=0;k<BATCH;k++)CHECK(equals(expected+k,results+k));
    DispatchStats s=dispatch_stats(d);
    printf("%s,%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%" PRIu64 ",%u,%" PRIu64 ",%" PRIu64 "\n",
        policy==DISPATCH_AUTO?"auto":"dense",cap,s.dense_ticks,s.sparse_ticks,queries,replays,
        steps,folds,slowest,maximum,end-start);
    fflush(stdout);
    dispatch_free(d);
}

int main(void){
    prepare();
    for(unsigned k=0;k<BATCH;k++)station(expected+k,samples[k],BEATS,false);
    puts("policy,window,dense,sparse,queries,replays,leaf_charges,folded,worst_index,worst_charges,wall_ns");
    compare(DISPATCH_DENSE,8192);
    compare(DISPATCH_AUTO,512);
    compare(DISPATCH_AUTO,2048);
    compare(DISPATCH_AUTO,8192);
    return 0;
}
