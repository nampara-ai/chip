#define main audit_history
#include "../../steward/native/verify.c"
#undef main

int main(void) {
    unsigned total=read_value(256);
    need(total>0);
    for(board=0;board<total;board++){
        setup();
        Id4State input[states];
        for(unsigned j=0;j<nstates;j++)input[j]=state();
        need(!publish&&read_value(1)==1&&read_value(states)==nstates);
        for(query=0;query<nstates;query++){
            need(read_value(states)==query&&read_value(3)==1);
            unsigned n=read_value(65536);
            Row r={.s=input[query]};
            while(r.rounds<n){
                tick(&r,input[query].pc);
                need(!r.hit);
            }
            need(id4_state_eq(r.s,state()));
            need(mask()==r.hit&&read_value(UINT_MAX)==r.elapsed);
            need(read_value(UINT_MAX)==r.rounds&&read_value(UINT_MAX)==r.partial);
            for(unsigned k=0;k<width;k++)need(read_value(UINT_MAX)==r.counts[k]);
            replies++;
        }
    }
    char extra;
    need(scanf(" %c",&extra)==EOF&&!ferror(stdin));
    printf("episodes=%u replies=%u ticks=%" PRIu64 "\n",total,replies,steps);
    return 0;
}
