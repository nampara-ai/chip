#define main previous_checker
#include "../../steward/native/verify.c"
#undef main

static unsigned mutations,boundaries,starts;

static void verify(Row x) {
    Id4State wanted=state();
    need(id4_state_eq(x.s,wanted));
    need(mask()==x.hit);
    need(read_value(UINT_MAX)==x.elapsed);
    need(read_value(UINT_MAX)==x.rounds);
    need(read_value(256)==x.partial);
    for(unsigned i=0;i<width;i++)need(read_value(UINT_MAX)==x.counts[i]);
    replies++;
    partials+=x.partial>0;
    stops+=x.hit!=0;
    query++;
}

static void sweep(Id4State input) {
    Row pair={.s=input},r={.s=input};
    while(!pair.hit&&pair.rounds<2)tick(&pair,input.pc);
    verify(pair);
    for(unsigned clock=0;clock<=pair.elapsed+1;clock++){
        if(clock&&!r.hit)tick(&r,input.pc);
        verify(r);
        boundaries++;
    }
    starts++;
}

static void flip(Id4State input,unsigned bit) {
    if(bit<64)input.ram^=UINT64_C(1)<<bit;
    else if(bit<68)input.regs^=1u<<(bit-64);
    else input.flags^=1u<<(bit-68);
    Row a={.s=input},prior;
    do {
        prior=a;
        tick(&a,input.pc);
    }while(!a.hit&&!a.rounds);
    verify(a);
    verify(prior);
    if(!a.hit)tick(&a,input.pc);
    verify(a);
    while(!a.hit&&a.rounds<33)tick(&a,input.pc);
    verify(a);
    mutations++;
}

int main(void) {
    records=read_value(256);
    need(records>0);
    for(board=0;board<records;board++){
        plan=query=0;
        setup();
        Id4State input[states];
        for(unsigned i=0;i<nstates;i++)input[i]=state();
        for(unsigned i=0;i<nstates;i++)sweep(input[i]);
        plan++;
        query=0;
        for(unsigned j=0;j<72;j++)flip(input[0],j);
    }
    char extra;
    need(scanf(" %c",&extra)==EOF&&!ferror(stdin));
    printf("boards=%u inputs=%u edited=%u boundaries=%u replies=%u partial=%u public=%u ticks=%" PRIu64 "\n",
           records,starts,mutations,boundaries,replies,partials,stops,steps);
    return 0;
}
