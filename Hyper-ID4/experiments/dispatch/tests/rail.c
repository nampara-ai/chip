#include "../native/dispatch.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"rail line %d, layout %u, stop %u, policy %u\n",__LINE__,layout,stop,mode); exit(1); } } while (0)
static unsigned layout, stop, mode;
enum { N = 8, POLICIES = 3 };
static const DispatchPolicy policies[POLICIES]={DISPATCH_AUTO, DISPATCH_DENSE, DISPATCH_SPARSE};

static Id4State state(void) {
    unsigned pc, regs, flags;
    uint64_t ram;
    CHECK(scanf("%u%u%u%" SCNu64,&pc,&regs,&flags,&ram)==4);
    CHECK(pc<256 && regs<65536 && flags<16);
    return (Id4State){.pc=pc,.regs=regs,.flags=flags,.ram=ram};
}

int main(void) {
    Id4Rom roms[N];
    uint8_t code[256];
    for (unsigned i=0;i<256;i++) {
        unsigned op;
        CHECK(scanf("%u",&op)==1 && op<256);
        code[i]=op;
    }
    for (unsigned i=0;i<N;i++) id4_rom_init(roms+i,code,sizeof code);
    Id4Watch watch={.op_mask=255,.op_value=0xc0,.mask.regs=0xf00,.value.regs=0x100};
    unsigned count,visible[N],target[N],ties=0;
    uint64_t ticks=0,transfers=0;
    while (scanf("%u",&count)==1) {
        layout++;
        CHECK(count && count<=100000);
        Device dev[N]={0};
        Wire links[N]={0};
        Id4Port port[POLICIES][N]={0};
        Dispatch *plan[POLICIES];
        size_t m=0;
        for (unsigned i=0;i<N;i++) CHECK(scanf("%u",visible+i)==1 && visible[i]<2);
        for (unsigned i=0;i<N;i++) CHECK(scanf("%u",target+i)==1 && target[i]<N);
        for (unsigned i=0;i<N;i++) {
            Id4State s=state();
            for (mode=0;mode<POLICIES;mode++) port[mode][i].state=s;
            unsigned open=id4_get_ram(s,3);
            CHECK(open<2);
            dev[i]=(Device){.watch=&watch,.count=open,.publish=open && visible[i]};
            if (open) links[m++]=(Wire){.source=i,.target=target[i],.trigger=1,
                .field=SOURCE_REG,.index=2,.digit=0,.scale=1,.mode=WRITE_ADD};
        }
        for (mode=0;mode<POLICIES;mode++) {
            plan[mode]=dispatch_compile(roms,dev,N,links,m,policies[mode]);
            CHECK(plan[mode]);
        }
        uint64_t left=count*27;
        while (left) {
            stop++;
            unsigned dt,sent,mask;
            CHECK(scanf("%u%u%u",&dt,&sent,&mask)==3);
            CHECK(dt && dt<=left && mask<256 && (mask || dt==left));
            Id4State expected[N];
            for (unsigned i=0;i<N;i++) expected[i]=state();
            unsigned signals=__builtin_popcount(mask);
            ties+=signals>1;
            for (mode=0;mode<POLICIES;mode++) {
                Receipt r;
                CHECK(dispatch_run(plan[mode],port[mode],N,left,16384,&r));
                CHECK(!r.saturated && r.elapsed==dt && r.routed==sent && r.signals==signals);
                uint64_t work=r.scalar+r.native+r.certified+r.folded;
                CHECK(work>=N*r.elapsed && (r.replays || work==N*r.elapsed));
                for (unsigned i=0;i<N;i++) {
                    CHECK(port[mode][i].hits==((mask>>i)&1));
                    CHECK(id4_state_eq(port[mode][i].state,expected[i]));
                }
            }
            ticks+=dt;
            transfers+=sent;
            left-=dt;
        }
        for (mode=0;mode<POLICIES;mode++) dispatch_free(plan[mode]);
    }
    CHECK(feof(stdin) && !ferror(stdin) && layout==104 && ties);
    printf("%u layouts, %u boundaries, %u ties, %" PRIu64 " clocks, %" PRIu64 " transfers per policy, %u state comparisons\n",
        layout,stop,ties,ticks,transfers,stop*N*POLICIES);
    return 0;
}
