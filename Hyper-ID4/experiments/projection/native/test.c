#define _POSIX_C_SOURCE 200809L
#include "images.inc"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define CHECK(e) do { if(!(e)){ fprintf(stderr,"failure at %d: %s\n",__LINE__,#e);exit(1); } } while(0)
enum { N=8, RUNS=64, BATCH=16, METHODS=5, ROUNDS=10, BEATS=100000 };
static const unsigned dwell[N]={2,3,2,4,3,2,3,2},dest[N]={1,2,3,0,5,6,7,4};
typedef struct {
    Id4Port p[N];
    uint64_t elapsed,routed,signals;
} Answer;

static Id4State samples[RUNS][N];
static Answer expected[RUNS],results[RUNS];
static unsigned rng=7187;

static unsigned draw(unsigned n){
    rng=rng*1664525u+1013904223u;
    return (uint32_t)(((uint64_t)rng*n)>>32);
}

static void prepare(void){
    for(unsigned k=0;k<RUNS;k++){
        unsigned q[N]={0};
        for(unsigned i=1+draw(15);i;i--)q[draw(N)]++;
        for(unsigned i=0;i<N;i++){
            Id4State *s=samples[k]+i;
            s->regs=16+draw(16)+(draw(16)<<8);
            s->pc=32*draw(8);
            s->flags=draw(16);
            s->ram=q[i]+(draw(dwell[i])<<4)+((dwell[i]-1)<<8)+4096;
        }
    }
}

static bool equals(const Answer *x,const Answer *y){
    if(x->elapsed!=y->elapsed||x->routed!=y->routed||x->signals!=y->signals)return false;
    for(unsigned i=0;i<N;i++)if(x->p[i].hits!=y->p[i].hits||
        !id4_state_eq(x->p[i].state,y->p[i].state))return false;
    return true;
}

static void station(Answer *a,const Id4State *s,unsigned beats,bool repeat){
    uint8_t q[N],left[N],mark[N],pulse[N];
    uint64_t sent=0,previous=0;
    unsigned span=1,begin=0;
    for(unsigned i=0;i<N;i++){
        q[i]=s[i].ram&15;
        left[i]=(s[i].ram>>4)&15;
        mark[i]=q[i]+16*left[i];
    }
    for(unsigned t=1;t<=beats;t++){
        for(unsigned i=0;i<N;i++){
            pulse[i]=!left[i]&&q[i];
            q[i]-=pulse[i];
            sent+=pulse[i];
            if(pulse[i])left[i]=dwell[i]-1;
            else if(left[i])left[i]--;
        }
        for(unsigned i=0;i<N;i++)q[dest[i]]+=pulse[i];
        if(!repeat||t==beats)continue;
        bool same=true;
        for(unsigned i=0;i<N;i++)if(mark[i]!=q[i]+16*left[i]){same=false;break;}
        if(same){
            unsigned period=t-begin,times=(beats-1-t)/period;
            t+=times*period;
            sent+=(sent-previous)*times;
            repeat=false;
        }else if(t-begin==span){
            for(unsigned i=0;i<N;i++)mark[i]=q[i]+16*left[i];
            span*=2;
            begin=t;
            previous=sent;
        }
    }
    *a=(Answer){.elapsed=beats*27,.routed=sent};
    for(unsigned i=0;i<N;i++){
        unsigned local=q[i]-pulse[(i&4)+((i+3)&3)];
        a->p[i].state=(Id4State){.ram=(s[i].ram&~UINT64_C(255))|q[i]|(left[i]<<4),
            .pc=s[i].pc+32*beats,.regs=16+256*pulse[i]+local,
            .flags=2+(!local)+4*(local>=8)+8*(pulse[i]&&local==7)};
    }
}

static Dispatch *base(const ProjectionImage *img,DispatchPolicy mode){
    Id4Rom rom[N];
    for(unsigned i=0;i<N;i++)id4_rom_init(rom+i,img->rom[i],256);
    Dispatch *old=dispatch_compile(rom,img->dev,N,img->wires,N,mode);
    CHECK(old);
    return old;
}

static void initialize(Answer *a,const Id4State *s){
    for(unsigned i=0;i<N;i++)a->p[i]=(Id4Port){.state=s[i]};
}

static void old_run(Answer *a,const Id4State *s,uint64_t deadline,Dispatch *p){
    initialize(a,s);
    Receipt r;
    CHECK(dispatch_run(p,a->p,N,deadline,8192,&r)&&!r.saturated);
    a->elapsed=r.elapsed;
    a->routed=r.routed;
    a->signals=r.signals;
}

static ProjectionLog advance(Answer *a,const Id4State *s,uint64_t deadline,ProjectedPlan *p){
    initialize(a,s);
    ProjectionLog r;
    CHECK(projected_run(p,a->p,N,deadline,8192,&r)&&!r.tail.saturated);
    a->elapsed=r.elapsed;
    a->routed=r.routed;
    a->signals=r.tail.signals;
    return r;
}

static void correctness(void){
    const ProjectionImage *imgs[]={&separate,&combined,&junctions,&publicly};
    unsigned checks=0,declines=0,publics=0,ties=0,folds=0,partials=0;
    for(unsigned j=0;j<4;j++){
        const ProjectionImage *img=imgs[j];
        Dispatch *ref=base(img,DISPATCH_DENSE);
        ProjectedPlan *p=projected_new(img);
        CHECK(p);
        for(unsigned k=0;k<RUNS;k++){
            for(unsigned i=0;i<=30;i++){
                uint64_t t=i<27?27*(1+k)+i:i==27?0:i==28?19:i==29?1:27000;
                Answer a,b;
                old_run(&a,samples[k],t,ref);
                ProjectionLog r=advance(&b,samples[k],t,p);
                CHECK(equals(&a,&b)&&r.accepted&&r.block.clocks==27&&r.block.key_bits==64&&r.block.history==1);
                CHECK(r.block.compiled+r.block.folded==N*r.block.elapsed);
                CHECK(r.block.elapsed<=t&&r.tail.elapsed<=27);
                checks++;publics+=a.signals!=0;ties+=a.signals>1;
                folds+=r.block.folded!=0;partials+=r.tail.elapsed!=0;
            }
            for(unsigned i=0;i<5;i++){
                Id4State s[N],copy[N];
                memcpy(s,samples[k],sizeof s);
                if(i==0)s[0].regs^=16;
                if(i==1)s[1].pc++;
                if(i==2)s[2].ram^=256;
                if(i==3)s[3].ram^=4096;
                if(i==4)s[4].regs^=4096;
                memcpy(copy,s,sizeof s);
                uint64_t counts[N]={47};
                Id4Projection block={.elapsed=37};
                CHECK(!img->prefix(s,N,counts,N,1111,&block));
                CHECK(counts[0]==47&&block.elapsed==37&&!memcmp(copy,s,sizeof s));
                Answer a,b;
                old_run(&a,s,1111,ref);
                ProjectionLog r=advance(&b,s,1111,p);
                CHECK(equals(&a,&b)&&!r.accepted);
                declines++;
            }
        }
        Id4Port ports[N]={0};
        ProjectionLog log={.elapsed=13};
        ports[7].state.flags=16;
        CHECK(!projected_run(p,ports,N,9,100,&log));
        CHECK(!projected_run(p,ports,1,9,100,&log));
        CHECK(log.elapsed==13&&ports[7].state.flags==16);
        projected_free(p);
        dispatch_free(ref);
    }
    CHECK(ties&&folds&&publics&&partials);
    printf("boundaries=%u guards=%u public=%u ties=%u folded=%u tails=%u\n",checks,declines,publics,ties,folds,partials);
}

static uint64_t now(void){
    struct timespec value;
    CHECK(clock_gettime(CLOCK_MONOTONIC,&value)==0);
    return (uint64_t)value.tv_sec*1000000000+value.tv_nsec;
}

static void trial(unsigned method,Dispatch *old,ProjectedPlan *parts,ProjectedPlan *whole){
    for(unsigned k=0;k<BATCH;k++){
        if(method<2)station(results+k,samples[k],BEATS,method==1);
        else if(method==2)old_run(results+k,samples[k],BEATS*27,old);
        else{
            ProjectionLog r=advance(results+k,samples[k],BEATS*27,method==3?parts:whole);
            CHECK(r.accepted&&r.block.elapsed==BEATS*27&&r.block.folded);
        }
    }
}

static void benchmark(bool timing){
    const char *name[]={"direct","specialized","dispatch","parts","whole"};
    uint64_t total=0;
    for(unsigned k=0;k<BATCH;k++){
        station(expected+k,samples[k],BEATS,false);
        total+=expected[k].routed;
    }
    if(timing)puts("round,mode,requests,transfers,setup_ns,execution_ns");
    for(unsigned round=0;round<(timing?ROUNDS+1:1);round++){
        for(unsigned col=0;col<METHODS;col++){
            const unsigned m=(round+col)%METHODS;
            uint64_t begin=now();
            Dispatch *old=m==2?base(&separate,DISPATCH_AUTO):NULL;
            ProjectedPlan *parts=m==3?projected_new(&separate):NULL;
            ProjectedPlan *whole=m==4?projected_new(&combined):NULL;
            uint64_t ready=now();
            trial(m,old,parts,whole);
            uint64_t end=now();
            for(unsigned i=0;i<BATCH;i++)CHECK(equals(expected+i,results+i));
            if(timing)printf("%u,%s,%u,%" PRIu64 ",%" PRIu64 ",%" PRIu64 "\n",round,name[m],BATCH,total,ready-begin,end-ready);
            projected_free(parts);
            projected_free(whole);
            dispatch_free(old);
        }
    }
    if(!timing)printf("layouts=%d methods=%d beats=%d transfers=%" PRIu64 "\n",BATCH,METHODS,BEATS,total);
}

int main(int argc,char **argv){
    bool timing=argc==2&&!strcmp(argv[1],"race");
    CHECK(argc==1||timing);
    prepare();
    if(!timing)correctness();
    benchmark(timing);
    return 0;
}
