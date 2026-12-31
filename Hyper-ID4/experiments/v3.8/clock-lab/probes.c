#include "blocks.c"

void alternate(const Id4State *initial) {
    assert(initial->pc==model.entry.pc);
    model.entry=*initial;
    model.setup=0;
    model.s.seed=stream_gather(model.entry.ram,model.s.core);
    assert(model.s.seed);
}

void perturb(unsigned k) {
    switch(k){
        case 0:model.prefix[1]++;break;
        case 1:model.word[1]^=1;break;
        case 2:model.tab[0][model.s.seed&255].next^=1;break;
        case 3:model.s.n_hold=0;break;
        case 4:model.prefix[model.count]--;break;
        default:abort();
    }
}
