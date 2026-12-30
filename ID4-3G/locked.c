#include "src/locked.h"
#include "src/args.h"
#include <stdio.h>

static bool row(FILE *csv,uint64_t cycle,uint32_t step,uint32_t phase,double t,LockedVoltages v){
    return fprintf(csv,"%" PRIu64 ",%" PRIu32 ",%" PRIu32 ",%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,"
                "%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g\n",
                cycle,step,phase,t,v.vdd,v.vss,v.vm,v.core,v.route,v.strobe6,v.strobe45,
                v.ddr12,v.ddr9,v.nyquist,v.txp,v.txn,v.rxp,v.rxn)>0;
}

int main(int argc,char **argv){
    uint64_t start=0,cycles=2;
    uint32_t subdivide=1,phases=1;
    int shape=LOCKED_LINEAR;
    double core=5.,memory=5.,link=1.;
    const char *mbits="10",*lbits="10",*path=NULL;
    bool summary=false;
    const Option options[]={
        {"--summary-only",.flag=&summary},{"--csv",.text=&path},
        {"--memory",.text=&mbits},{"--memory-bits",.text=&mbits},
        {"--link",.text=&lbits},{"--link-bits",.text=&lbits},
        {"--edge",.choice=&shape,.labels={"linear","cosine"}},
        {"--core-ps",.real=&core},{"--memory-ps",.real=&memory},{"--link-ps",.real=&link},
        {"--cycles",.count=&cycles},{"--start-cycle",.count=&start},
        {"--subdivide",.small=&subdivide},{"--phases",.small=&phases},{0}
    };
    LockedPlan p;
    if(!parse_args(argc,argv,options)||(summary&&path)||!cycles||cycles>UINT64_MAX-start||
       !locked_plan(&p,subdivide,phases,shape,core,memory,link,mbits,lbits)||
       cycles>(UINT64_MAX/p.phases-1)/p.steps)return 64;
    FILE *csv=NULL;
    if(!summary){
        csv=path&&strcmp(path,"-")?fopen(path,"w"):stdout;
        if(!csv)return 73;
        if(fputs("cycle,step,phase,elapsed_s,VDD_V,VSS_V,VM_V,core_V,route_V,strobe6_V,strobe45_V,"
                 "ddr12_V,ddr9_V,nyquist_V,txp_V,txn_V,rxp_V,rxn_V\n",csv)<0)return 74;
    }
    uint64_t samples=0;
    double dt=1./(3.e9*p.steps),skew=0.,loss=0.,imbalance=0.;
    for(uint64_t tick=0;tick<=cycles*p.steps;tick++){
        uint64_t cycle=start+tick/p.steps;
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
            start,cycles,p.steps,p.phases,samples,dt,shape==LOCKED_LINEAR?"linear":"cosine",
            core,memory,link,skew,loss,imbalance);
    return 0;
}
