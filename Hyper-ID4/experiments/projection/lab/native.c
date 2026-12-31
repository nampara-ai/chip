#include "projection.h"
#include "fabric.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

typedef bool (*Block)(Id4State *,size_t,uint64_t *,size_t,uint64_t,Id4Projection *);

enum { DEVICES = 8, ROUTES = 64, REQUESTS = 32 };
typedef struct {
    Block run;
    size_t n, m, calls;
    uint8_t rom[DEVICES][256];
    Id4State initial[DEVICES];
    Id4Watch tests[DEVICES][64];
    unsigned nt[DEVICES];
    uint64_t mask[DEVICES];
    Wire link[ROUTES];
    uint64_t limits[REQUESTS];
} Board;

#include "trials.h"

static bool hit(Id4State s, uint8_t op, Id4Watch w) {
    return !(((op^w.op_value)&w.op_mask) || ((s.pc^w.value.pc)&w.mask.pc) ||
             ((s.flags^w.value.flags)&w.mask.flags) || ((s.regs^w.value.regs)&w.mask.regs) ||
             ((s.ram^w.value.ram)&w.mask.ram));
}

static unsigned field(Id4State s, Wire w) {
    switch (w.field) {
        case SOURCE_RAM: return id4_get_ram(s,w.index);
        case SOURCE_REG: return id4_get_reg(s,w.index);
        case SOURCE_PC: return (s.pc>>(w.index*4)) & 15;
        case SOURCE_FLAGS: return s.flags;
    }
    abort();
}

static bool step(const Board *b, Id4State *states, uint64_t *counts, uint64_t *hits) {
    Id4State snapshot[DEVICES];
    bool visible=false;
    for (size_t i=0;i<b->n;++i) {
        uint8_t op=b->rom[i][states[i].pc];
        snapshot[i]=states[i]=id4_step(states[i],op);
        hits[i]=0;
        for (unsigned j=0;j<b->nt[i];++j)
            if (hit(states[i],op,b->tests[i][j])) hits[i]|=UINT64_C(1)<<j;
    }
    const WriteMode modes[]={WRITE_SET,WRITE_XOR,WRITE_ADD};
    for (unsigned p=0;p<3;++p) for (size_t k=0;k<b->m;++k) {
        const Wire w=b->link[k];
        if (modes[p]!=w.mode || !(hits[w.source]&w.trigger)) continue;
        counts[k]++;
        unsigned x=field(snapshot[w.source],w);
        unsigned value=(unsigned)((int)x*w.scale+w.bias)&15;
        Id4State dst=states[w.target];
        unsigned old=id4_get_ram(dst,w.digit);
        if (w.mode==WRITE_XOR) value^=old;
        if (w.mode==WRITE_ADD) value+=old;
        states[w.target].ram=id4_set_ram(dst.ram,w.digit,value);
    }
    for (size_t i=0;i<b->n;++i) {
        hits[i]&=b->mask[i];
        if (hits[i]) visible=true;
    }
    return visible;
}

int main(void) {
    for (size_t i=0;i<sizeof boards / sizeof *boards;++i) {
        const Board *b=&boards[i];
        for (size_t j=0;j<b->calls;++j) {
            Id4State s[DEVICES];
            uint64_t counts[ROUTES]={0},hits[DEVICES]={0},limit=b->limits[j];
            for (size_t k=0;k<b->n;++k) s[k]=b->initial[k];
            Id4Projection a={0};
            if (!b->run(s,b->n,counts,b->m,limit,&a)) return 1;
            if (!a.clocks || a.elapsed>limit || a.elapsed%a.clocks ||
                a.folded+a.compiled!=a.elapsed*b->n) return 2;
            uint64_t t=a.elapsed;
            while (t<limit) {
                if (t-a.elapsed>=a.clocks) return 3;
                ++t;
                if (step(b,s,counts,hits)) break;
            }
            printf("%zu %zu %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64,i,j,t,a.elapsed,a.compiled,a.folded);
            for (size_t k=0;k<b->n;++k)
                printf(" %u %u %u %" PRIu64 " %" PRIu64,(unsigned)s[k].pc,(unsigned)s[k].regs,
                       (unsigned)s[k].flags,s[k].ram,hits[k]);
            for (size_t k=0;k<b->m;++k) printf(" %" PRIu64,counts[k]);
            puts("");
        }
    }
    return 0;
}
