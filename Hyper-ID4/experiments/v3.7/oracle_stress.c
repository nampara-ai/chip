#include "oracle.c"
#include "layer4/jit_compiler.h"
#include <dlfcn.h>
#include <inttypes.h>
#include <string.h>
#include <stdatomic.h>

enum { STRIDE=8192, MINIMUM=4096, BUILD=1<<26 };
typedef struct {
    uint64_t cycles, rounds, edge_cycles, edges, probes, history;
} Counts;

typedef struct {
    Machine state;
    Counts counts;
} Receipt;

typedef struct {
    Id4JitModule module;
    uint64_t *plain,*fixed,*dynamic,*history,*probes;
    _Atomic uint64_t *bytes,*build;
} Module;

static Id4Rom rom;
static Module native,exact;
static int audit,self;
static unsigned fixture;
static uint64_t seed,initial_seed,observed,zeroes,guarded,split,steps,calibrated;
static uint64_t cold,warm,credited,max_history,max_probes;
static int indexed;
static uint64_t build_ns;
static const char *names[]={"ripple32","classify32","scan32"};

static void dump(const char *label,Receipt a) {
    fprintf(stderr,"%s PC=%u R=%04x F=%x RAM=%016"PRIx64" debit=%"PRIu64" for %"PRIu64
        " rounds edge=%"PRIu64" for %"PRIu64" probes=%"PRIu64" history=%"PRIu64"\n",
        label,a.state.pc,a.state.regs,a.state.flags,a.state.ram,a.counts.cycles,a.counts.rounds,
        a.counts.edge_cycles,a.counts.edges,a.counts.probes,a.counts.history);
}

static void failure(const char *why) {
    fprintf(stderr,"FAIL %s #%"PRIu64" seed=%"PRIu64" %s\n",names[fixture],observed,initial_seed,why);
    exit(1);
}

static uint64_t random64(void) {
    seed^=seed<<13;
    seed^=seed>>7;
    seed^=seed<<17;
    return seed;
}

static int same(Machine a,Machine b) {
    return a.pc==b.pc && a.ram==b.ram && a.flags==b.flags && a.regs==b.regs;
}

static int charges(Counts a,Counts b) {
    return a.rounds==b.rounds && a.cycles==b.cycles && a.edges==b.edges &&
           a.edge_cycles==b.edge_cycles && a.probes==b.probes && a.history==b.history;
}

static Machine scalar(Machine s,uint64_t n) {
    if(!step_ref(&s,rom.bytes,n))failure("scalar opcode");
    steps+=n;
    return s;
}

static Machine start(uint32_t t,unsigned flags) {
    Machine s={0};
    s.ram=(random64()<<32)|word_ref(t);
    s.regs=(uint16_t)(0x4710|(random64()&15));
    s.pc=9;
    s.flags=(uint8_t)flags;
    return s;
}

static uint32_t subphase(uint32_t t,uint64_t r) {
    return t==PERIOD ? PERIOD : (uint32_t)(((uint64_t)t+PERIOD-r%PERIOD)%PERIOD);
}

static uint64_t history(uint32_t t,uint64_t credited_rounds) {
    if(t==PERIOD)return 1;
    uint32_t y=word_ref(t);
    uint32_t need=fixture==RIPPLE ? 0x11111110u : fixture==CLASSIFY ? 7u:1u;
    uint64_t seen=0;
    while(need && seen<credited_rounds){
        ++seen;
        if(fixture==RIPPLE)need&=~y;
        else if(fixture==CLASSIFY)need&=~((y&1)?1u<<((y&3)==1?1:2):1u);
        else if(y%16)need=0;
        y=reverse(y);
        if(seen>96)failure("historical gap bound");
    }
    return seen;
}

static Counts predict(uint32_t t,uint64_t n,Return r,int built) {
    Counts want={0};
    if(n<MINIMUM)return want;
    if(!r.rounds)failure("no returns");
    want.rounds=r.rounds-1;
    want.cycles=charge_ref(fixture,t,want.rounds);
    uint32_t finish=subphase(t,want.rounds);
    want.history=history(finish,want.rounds);
    if(!built && t!=PERIOD){
        want.edges=want.rounds;
        want.edge_cycles=want.cycles;
    }else if(t!=PERIOD){
        uint64_t phase=t?PERIOD-t:0;
        uint64_t first=(STRIDE-phase%STRIDE)%STRIDE;
        if(first>PERIOD-phase)first=PERIOD-phase;
        want.probes=r.rounds<first?r.rounds:first;
        if(want.rounds<=first){
            want.edges=want.rounds;
            want.edge_cycles=want.cycles;
        }else{
            uint64_t last=finish?(PERIOD-finish)%STRIDE:0;
            want.edges=first+last;
            want.edge_cycles=charge_ref(fixture,t,first)+
                (want.cycles-charge_ref(fixture,t,want.rounds-last));
        }
    }
    return want;
}

static Return answer(uint32_t t,Machine s,uint64_t n) {
    Return r;
    if(!check_ref(fixture,t,&s,rom.bytes,n,&r))failure("reference domain");
    uint64_t available=s.pc?n:n<9?0:n-9;
    uint64_t debit=charge_ref(fixture,t,r.rounds);
    unsigned next=cost(fixture,word_ref(subphase(t,r.rounds+1)));
    if(r.debit!=debit || debit>available || available-debit>=next)failure("clock inversion");
    if(n<=65536){
        ++calibrated;
        Machine replay=scalar(s,n);
        if(!same(replay,r.end)){
            dump("initial",(Receipt){.state=s});
            dump("reference",(Receipt){.state=r.end});
            dump("scalar",(Receipt){.state=replay});
            fprintf(stderr,"phase=%"PRIu32" n=%"PRIu64"\n",t,n);
            failure("scalar calibration");
        }
    }
    return r;
}

static void compile(Module *m,int analytical) {
    int ok=analytical ? jit_compile_exact(&m->module,&rom) : jit_compile_rom(&m->module,&rom);
    if(!ok)failure("compile");
    void *h=m->module.dl_handle;
    m->plain=dlsym(h,"id4_plain");
    m->fixed=dlsym(h,"id4_region_cycles");
    m->dynamic=dlsym(h,"id4_dynamic_cycles");
    if((!!m->plain)!=audit || (!!m->fixed)!=audit)failure("audit unavailable");
    if(analytical){
        const char *plan=dlsym(h,"id4_plan_9");
        if(!plan || strcmp(plan,"stream"))failure("missing stream");
        m->probes=dlsym(h,"id4_stream_probes");
        m->history=dlsym(h,"id4_stream_history");
        m->bytes=dlsym(h,"id4_stream_bytes");
        m->build=dlsym(h,"id4_stream_build_ns");
        if(!m->probes || !m->history || !m->bytes || !m->build || *m->bytes || *m->build)
            failure("initial meter");
    }
}

static void verify(Module *m,Machine s,uint64_t n,Receipt expected,uint32_t t) {
    if(self)return;
    Id4State actual={s.ram,s.regs,s.pc,s.flags};
    if(audit){
        *m->plain=*m->fixed=0;
        if(m->dynamic)*m->dynamic=0;
    }
    m->module.fn(&actual,n);
    Receipt got={
        .state={actual.ram,actual.regs,actual.pc,actual.flags},
        .counts={
            jit_evaluated_cycles(&m->module),jit_evaluated_rounds(&m->module),
            jit_edge_cycles(&m->module),jit_edge_rounds(&m->module),
            m->probes?*m->probes:0,m->history?*m->history:0
        }
    };
    if(got.counts.probes!=jit_stream_probes(&m->module) || got.counts.history!=jit_stream_history(&m->module) ||
       (m->bytes?*m->bytes:0)!=jit_stream_bytes(&m->module) || (m->build?*m->build:0)!=jit_stream_build_ns(&m->module))
        failure("public meter");
    if(audit && (Wide37)*m->plain+*m->fixed+(m->dynamic?*m->dynamic:0)+got.counts.cycles!=n)
        failure("audited clocks");
    if(!same(expected.state,got.state) || !charges(expected.counts,got.counts)){
        dump("initial",(Receipt){.state=s});
        dump("expected",expected);
        dump("actual",got);
        fprintf(stderr,"phase=%"PRIu32" budget=%"PRIu64" indexed=%d\n",t,n,indexed);
        failure(m==&exact?"exact":"native");
    }
    if(m==&exact){
        if(indexed){
            ++warm;
            if(*m->bytes!=8388608)failure("incorrect index size");
            if(!build_ns)build_ns=*m->build;
            if(build_ns!=*m->build)failure("index rebuilt");
        }else{
            ++cold;
            if(*m->bytes || *m->build)failure("premature index");
        }
        credited+=got.counts.rounds!=0;
        if(got.counts.history>max_history)max_history=got.counts.history;
        if(got.counts.probes>max_probes)max_probes=got.counts.probes;
    }
    ++observed;
}

static void meter(uint32_t t,Machine s,uint64_t n,uint64_t prefix,Return w) {
    uint64_t budget=n>prefix?n-prefix:0;
    if(budget>=BUILD && t!=PERIOD)indexed=1;
    Counts rc=predict(t,budget,w,indexed);
    verify(&exact,s,n,(Receipt){w.end,rc},t);
    if(n<=65536 || n==1000000000ULL)
        verify(&native,s,n,(Receipt){.state=w.end},t);
}

static void probe(uint32_t t,Machine s,uint64_t n,int cuts) {
    Return w=answer(t,s,n);
    uint64_t initial=s.pc?0:9;
    meter(t,s,n,initial,w);
    if(t==PERIOD)++zeroes;
    if(!cuts || !n)return;
    uint64_t cut=random64()%n;
    Return first=answer(t,s,cut);
    meter(t,s,cut,initial,first);
    Machine head=first.end;
    uint64_t prefix=0;
    while(head.pc!=9 && prefix<n-cut){
        head=scalar(head,1);
        if(++prefix>87)failure("partition return");
    }
    uint32_t u=subphase(t,first.rounds+(cut>=initial && prefix && head.pc==9));
    Return last={.end=head};
    if(head.pc==9)last=answer(u,head,n-cut-prefix);
    if(!same(last.end,w.end))failure("oracle partition");
    meter(u,first.end,n-cut,prefix,last);
    ++split;
}

static void adjacent(uint32_t t,Machine s,uint64_t r) {
    uint64_t n=charge_ref(fixture,t,r);
    if(!n || n==UINT64_MAX)failure("adjacent overflow");
    probe(t,s,n-1,0);
    probe(t,s,n,1);
    probe(t,s,n+1,0);
}

static void boundaries(void) {
    for(unsigned i=0;i<256;i++)probe(0,(Machine){0},i,1);
    for(unsigned i=4096;i<=4110;i++)probe(0,(Machine){0},i,1);
    for(unsigned f=0;f<16;f++){
        Machine z=start(PERIOD,f);
        probe(PERIOD,z,UINT64_MAX,1);
        probe(PERIOD,z,4095,1);
        probe(PERIOD,z,4096,1);
        adjacent(PERIOD,z,96);
        for(unsigned w=0;w<4;w++){
            uint32_t t=witness_ref(w);
            Machine s=start(t,f);
            for(unsigned j=0;j<176;j++)probe(t,s,j,0);
            static const unsigned gaps[]={32,95,41,28};
            adjacent(t,s,gaps[w]);
            adjacent(t,s,gaps[w]+1);
            adjacent(t,s,gaps[w]+2);
            probe(t,s,8192,1);
        }
    }
    uint32_t witness=fixture==RIPPLE?0:witness_ref(fixture==CLASSIFY?1:3);
    unsigned gap=fixture==RIPPLE?22:fixture==CLASSIFY?95:28;
    uint32_t t=(uint32_t)(((uint64_t)witness+128)%PERIOD);
    Machine extremal=start(t,15);
    adjacent(t,extremal,128+gap+1);
    probe(0,(Machine){0},9+BUILD-1,0);
    probe(0,(Machine){0},9+BUILD,0);
    probe(0,(Machine){0},9+BUILD+1,0);
    adjacent(t,extremal,128+gap+1);
    probe(PERIOD,start(PERIOD,15),UINT64_MAX,1);
    probe(0,(Machine){0},1000000000ULL,1);
    probe(0,(Machine){0},UINT64_MAX,1);
    uint64_t lap=index37[NODES-1].price[fixture];
    for(int i=-87;i<=87;i++){
        probe(0,(Machine){0},9+lap+i,1);
        probe(0,(Machine){0},9+2*lap+i,1);
    }
    uint32_t begin[]={0,1,2,STRIDE-1,STRIDE,STRIDE+1,PERIOD-STRIDE-1,PERIOD-STRIDE,
                      PERIOD-STRIDE+1,PERIOD-2,PERIOD-1};
    for(unsigned i=0;i<sizeof begin/sizeof *begin;i++){
        uint32_t t=begin[i];
        Machine s=start(t,15);
        uint64_t a=t?t:PERIOD;
        for(int d=-2;d<=2;d++){
            adjacent(t,s,STRIDE+d+1);
            adjacent(t,s,a+PERIOD+d+1);
            adjacent(t,s,(uint64_t)PERIOD+d+1);
        }
        probe(t,s,UINT64_MAX,1);
    }
}

static void randomized(void) {
    for(unsigned j=0;j<1536;j++){
        uint32_t t=random64()%PERIOD;
        Machine s=start(t,j&15);
        probe(t,s,random64()&65535,1);
        probe(t,s,j<16?UINT64_MAX:random64(),1);
        uint64_t target=1+random64()%(UINT64_MAX/87-2);
        adjacent(t,s,target);
    }
    for(unsigned i=0;i<2048;i++){
        uint32_t t=random64()%PERIOD;
        Machine s=start(t,i%16);
        s.regs^=1u<<(4+i%12);
        unsigned n=4096+random64()%4096;
        int recovers=fixture==SCAN && i%12>=8;
        if(recovers && (s.ram&(1u<<31)))s.ram^=(uint64_t)((s.regs>>12)^4)<<19;
        Machine end=scalar(s,n);
        verify(&native,s,n,(Receipt){.state=end},t);
        if(recovers){
            Machine header=s;
            unsigned lead=0;
            do {
                header=scalar(header,1);
                if(++lead>87)failure("guard did not recover");
            }while(header.pc!=9);
            uint32_t u=subphase(t,1);
            Return actual=answer(u,header,n-lead);
            if(!same(actual.end,end))failure("guard reference");
            meter(u,s,n,lead,actual);
        }else verify(&exact,s,n,(Receipt){.state=end},t);
        ++guarded;
    }
}

int main(int argc,char **argv) {
    if(argc!=6)return 2;
    if(!read_marks(argv[1]))failure("reverse marks");
    self=strcmp(argv[2],"reference")==0;
    audit=!self && strcmp(argv[2],"release")!=0;
    fixture=(unsigned)strtoul(argv[3],NULL,10);
    initial_seed=seed=strtoull(argv[4],NULL,10);
    if(!seed || fixture>=STREAMS)return 2;
    FILE *f=fopen(argv[5],"rb");
    uint8_t data[256];
    if(!f)failure("ROM");
    size_t len=fread(data,1,sizeof data,f);
    if(!len || ferror(f) || fgetc(f)!=EOF || fclose(f))failure("read ROM");
    id4_rom_init(&rom,data,len);
    if(!self){
        compile(&native,0);
        compile(&exact,1);
    }
    boundaries();
    randomized();
    probe(0,(Machine){0},0,0);
    if(!self){
        jit_free(&exact.module);
        jit_free(&native.module);
    }
    printf("{\"name\":\"%s\",\"seed\":%"PRIu64",\"mode\":\"%s\",\"calls\":%"PRIu64
        ",\"splits\":%"PRIu64",\"scalar_steps\":%"PRIu64",\"scalar_endpoints\":%"PRIu64
        ",\"zero_starts\":%"PRIu64",\"guard_checks\":%"PRIu64",\"cold\":%"PRIu64",\"warm\":%"PRIu64
        ",\"credited\":%"PRIu64",\"max_history\":%"PRIu64",\"max_probes\":%"PRIu64"}\n",
        names[fixture],initial_seed,argv[2],observed,split,steps,calibrated,zeroes,guarded,cold,warm,
        credited,max_history,max_probes);
    return 0;
}
