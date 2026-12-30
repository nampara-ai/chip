#ifndef CHIP_LOCKED_H
#define CHIP_LOCKED_H
#include <math.h>
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

static inline double locked_core(uint64_t tick){
    int i=(int)(tick%1000);
    if(i<13)return (25+2*i)/50.;
    if(i<488)return 1.;
    if(i<513)return (1025-2*i)/50.;
    if(i<988)return 0.;
    return (2*i-1975)/50.;
}

enum LockedEdge {LOCKED_LINEAR,LOCKED_COSINE};

typedef struct {
    const char *bits;
    uint32_t count;
} LockedPattern;

typedef struct {
    uint32_t steps,phases;
    enum LockedEdge shape;
    double core_ps,memory_ps,link_ps;
    LockedPattern memory,link;
} LockedPlan;

typedef struct {
    double vdd,vss,vm,core,route,strobe6,strobe45,ddr12,ddr9,nyquist,txp,txn,rxp,rxn;
} LockedVoltages;

static inline bool locked_pattern(LockedPattern *out,const char *bits){
    if(!out||!bits||!*bits)return false;
    uint32_t n=0;
    while(bits[n]){
        if(n==UINT32_MAX||(bits[n]!='1'&&bits[n]!='0'))return false;
        n++;
    }
    *out=(LockedPattern){bits,n};
    return true;
}

static inline bool locked_plan(LockedPlan *out,uint32_t subdivide,uint32_t phases,
        enum LockedEdge shape,double core_ps,double memory_ps,double link_ps,
        const char *memory,const char *link){
    if(!out||!subdivide||subdivide>1000000||!phases||phases>1024||
       (shape!=LOCKED_LINEAR&&shape!=LOCKED_COSINE)||!(core_ps>=3.33&&core_ps<=16.67)||
       !(memory_ps>=1.&&memory_ps<=8.33)||!(link_ps>=.5&&link_ps<=1.5))return false;
    LockedPlan p={.steps=subdivide*1000,.phases=phases,.shape=shape,
                  .core_ps=core_ps,.memory_ps=memory_ps,.link_ps=link_ps};
    if(!locked_pattern(&p.memory,memory)||!locked_pattern(&p.link,link))return false;
    *out=p;
    return true;
}

static inline double locked_voltage(const LockedPlan *p,uint64_t cycle,uint32_t step,uint32_t phase,
        int edges,double slew,LockedPattern pattern,uint8_t *bit){
    int64_t denom=(int64_t)p->steps*p->phases;
    int64_t pos=(int64_t)step*edges*p->phases-2*(int64_t)phase*p->steps;
    int64_t center=(pos+2*denom+denom/2)/denom-2;
    int64_t n=pattern.count;
    int64_t i=((int64_t)(cycle%pattern.count)*edges+center+2*n)%n;
    char next=pattern.bits[i];
    int64_t signed_offset=pos-center*denom;
    char prev=pattern.bits[i?i-1:n-1];
    if(bit)*bit=(signed_offset<0?prev:next)=='1';
    if(next==prev)return next=='1';
    if(next=='0')signed_offset=-signed_offset;
    double scale=slew*edges*(double)denom;
    if(p->shape==LOCKED_LINEAR){
        double t=400.*(double)signed_offset;
        if(t>=scale)return 1.;
        if(t<=-scale)return 0.;
        return (scale+t)/(2.*scale);
    }
    double u=(2000./3.)*asin(.6)*(double)signed_offset/scale;
    if(u>=acos(0.))return 1.;
    if(u<=-acos(0.))return 0.;
    return .5+.5*sin(u);
}

static inline double locked_lane(const LockedPlan *p,uint64_t cycle,uint32_t step,uint32_t phase,
        int edges,double slew,LockedPattern pattern){
    return locked_voltage(p,cycle,step,phase,edges,slew,pattern,NULL);
}

static inline bool locked_read(const LockedPlan *p,uint64_t cycle,uint32_t step,uint32_t phase,
        LockedVoltages *out){
    if(!p||!out||phase>=p->phases||step>=p->steps||!p->memory.count||!p->link.count)return false;
    const LockedPattern clock={"10",2};
    LockedVoltages v={.vdd=1.,.vss=0.,.vm=.5};
    v.core=locked_lane(p,cycle,step,0,2,p->core_ps,clock);
    v.route=v.core;
    v.strobe6=locked_lane(p,cycle,step,phase,4,p->memory_ps,clock);
    v.strobe45=locked_lane(p,cycle,step,phase,3,p->memory_ps,clock);
    v.ddr12=locked_lane(p,cycle,step,phase,4,p->memory_ps,p->memory);
    v.ddr9=locked_lane(p,cycle,step,phase,3,p->memory_ps,p->memory);
    v.nyquist=locked_lane(p,cycle,step,0,75,p->link_ps,clock);
    v.txp=locked_lane(p,cycle,step,0,75,p->link_ps,p->link);
    v.txn=1.-v.txp;
    v.rxp=v.txp;
    v.rxn=v.txn;
    *out=v;
    return true;
}
#endif
