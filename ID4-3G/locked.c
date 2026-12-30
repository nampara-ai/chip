#include "src/locked.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

typedef struct {
    uint64_t start,cycles;
    uint32_t subdivide,phases;
    enum LockedEdge shape;
    double core,memory,link;
    const char *mbits,*lbits,*path;
    bool summary;
} Config;

static bool number(const char *s,double *out){
    char *end;
    errno=0;
    double x=strtod(s,&end);
    if(!*s||*end||errno||!isfinite(x))return false;
    *out=x;
    return true;
}

static bool uint_arg(const char *s,uint64_t *out){
    if(!*s||strspn(s,"0123456789")!=strlen(s))return false;
    char *end;
    errno=0;
    uintmax_t x=strtoumax(s,&end,10);
    if(*end||errno||x>UINT64_MAX)return false;
    *out=(uint64_t)x;
    return true;
}

static bool options(int argc,char **argv,Config *c,LockedPlan *p){
    *c=(Config){0,2,1,1,LOCKED_LINEAR,5.,5.,1.,"10","10",NULL,false};
    for(int i=1;i<argc;i++){
        const char *key=argv[i];
        if(!strcmp(key,"--summary-only")){
            c->summary=true;
            continue;
        }
        if(++i>=argc)return false;
        const char *v=argv[i];
        if(!strcmp(key,"--csv"))c->path=v;
        else if(!strcmp(key,"--memory")||!strcmp(key,"--memory-bits"))c->mbits=v;
        else if(!strcmp(key,"--link")||!strcmp(key,"--link-bits"))c->lbits=v;
        else if(!strcmp(key,"--edge")){
            if(!strcmp(v,"linear"))c->shape=LOCKED_LINEAR;
            else if(!strcmp(v,"cosine"))c->shape=LOCKED_COSINE;
            else return false;
        }else if(!strcmp(key,"--core-ps")){
            if(!number(v,&c->core))return false;
        }else if(!strcmp(key,"--memory-ps")){
            if(!number(v,&c->memory))return false;
        }else if(!strcmp(key,"--link-ps")){
            if(!number(v,&c->link))return false;
        }else{
            uint64_t n;
            if(!uint_arg(v,&n))return false;
            if(!strcmp(key,"--cycles"))c->cycles=n;
            else if(!strcmp(key,"--start-cycle"))c->start=n;
            else if(n>UINT32_MAX)return false;
            else if(!strcmp(key,"--phases"))c->phases=(uint32_t)n;
            else if(!strcmp(key,"--subdivide"))c->subdivide=(uint32_t)n;
            else return false;
        }
    }
    if(!locked_plan(p,c->subdivide,c->phases,c->shape,c->core,c->memory,c->link,c->mbits,c->lbits))return false;
    return !(c->summary&&c->path)&&c->cycles&&c->cycles<=UINT64_MAX-c->start&&
        c->cycles<=(UINT64_MAX/p->phases-1)/p->steps;
}

static bool row(FILE *csv,uint64_t cycle,uint32_t step,uint32_t phase,double t,LockedVoltages v){
    return fprintf(csv,"%" PRIu64 ",%" PRIu32 ",%" PRIu32 ",%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,"
                "%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g\n",
                cycle,step,phase,t,v.vdd,v.vss,v.vm,v.core,v.route,v.strobe6,v.strobe45,
                v.ddr12,v.ddr9,v.nyquist,v.txp,v.txn,v.rxp,v.rxn)>0;
}

int main(int argc,char **argv){
    Config c;
    LockedPlan p;
    if(!options(argc,argv,&c,&p))return 64;
    FILE *csv=NULL;
    if(!c.summary){
        csv=c.path&&strcmp(c.path,"-")?fopen(c.path,"w"):stdout;
        if(!csv)return 73;
        if(fputs("cycle,step,phase,elapsed_s,VDD_V,VSS_V,VM_V,core_V,route_V,strobe6_V,strobe45_V,"
                 "ddr12_V,ddr9_V,nyquist_V,txp_V,txn_V,rxp_V,rxn_V\n",csv)<0)return 74;
    }
    uint64_t samples=0;
    double dt=1./(3.e9*p.steps),skew=0.,loss=0.,imbalance=0.;
    for(uint64_t tick=0;tick<=c.cycles*p.steps;tick++){
        uint64_t cycle=c.start+tick/p.steps;
        uint32_t step=(uint32_t)(tick%p.steps);
        for(uint32_t phase=0;phase<p.phases;phase++){
            LockedVoltages v;
            if(!locked_read(&p,cycle,step,phase,&v))return 65;
            skew=fmax(skew,fabs(v.route-v.core));
            loss=fmax(loss,fmax(fabs(v.txp-v.rxp),fabs(v.txn-v.rxn)));
            imbalance=fmax(imbalance,fabs(v.txp+v.txn-1.));
            if(csv&&!row(csv,cycle,step,phase,tick*dt,v))return 74;
            samples++;
        }
    }
    if(csv&&(fflush(csv)||(csv!=stdout&&fclose(csv))))return 74;
    fprintf(stderr,"{\"start_cycle\":%" PRIu64 ",\"cycles\":%" PRIu64 ",\"steps_per_cycle\":%" PRIu32
            ",\"phases\":%" PRIu32 ",\"samples\":%" PRIu64 ",\"clock_hz\":3000000000,"
            "\"memory_hz\":[6000000000,4500000000],\"ddr_bps\":[12000000000,9000000000],"
            "\"nyquist_hz\":112500000000,\"link_bps\":225000000000,\"power_hz\":0,"
            "\"dt_s\":%.17g,\"edge\":\"%s\",\"core_ps\":%.17g,\"memory_ps\":%.17g,\"link_ps\":%.17g,"
            "\"route_error_V\":%.17g,\"link_loss_V\":%.17g,\"differential_error_V\":%.17g}\n",
            c.start,c.cycles,p.steps,p.phases,samples,dt,c.shape==LOCKED_LINEAR?"linear":"cosine",
            c.core,c.memory,c.link,skew,loss,imbalance);
    return 0;
}
