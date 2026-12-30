#include "wire_proto.h"
#include "device/ideal.h"
#include <errno.h>
#include <inttypes.h>
#include <stdlib.h>

static bool count(const char *s,uint64_t *v){
    if(!*s||strspn(s,"0123456789")!=strlen(s))return false;
    char *end;
    errno=0;
    uintmax_t n=strtoumax(s,&end,10);
    if(errno||*end||!n||n>(UINT64_MAX-1)/1000)return false;
    *v=n;
    return true;
}

static bool number(const char *s,double *x){
    char *end;
    errno=0;
    double v=strtod(s,&end);
    if(errno||!*s||*end||!isfinite(v))return false;
    *x=v;
    return true;
}

static WireSample samples[4096];
static IdealBias table[4000];

int main(int argc,char **argv){
    const char *bits="1011";
    enum IdealMode mode=IDEAL_RZ;
    enum IdealShape shape=IDEAL_LINEAR;
    double low=0.,high=1.,rise=5.,fall=5.;
    IdealPins rails={0.,1.,0.,0.};
    uint64_t cycles=0;
    for(int i=1;i<argc;i++){
        const char *key=argv[i];
        if(++i>=argc)return 64;
        const char *value=argv[i];
        if(!strcmp(key,"--bits"))bits=value;
        else if(!strcmp(key,"--cycles")){
            if(!count(value,&cycles))return 64;
        }else if(!strcmp(key,"--mode")){
            if(!strcmp(value,"clk"))mode=IDEAL_CLOCK;
            else if(!strcmp(value,"nrz"))mode=IDEAL_NRZ;
            else if(!strcmp(value,"rz"))mode=IDEAL_RZ;
            else return 64;
        }else if(!strcmp(key,"--edge")){
            if(!strcmp(value,"linear"))shape=IDEAL_LINEAR;
            else if(!strcmp(value,"cosine"))shape=IDEAL_COSINE;
            else return 64;
        }else{
            double x;
            if(!number(value,&x))return 64;
            if(!strcmp(key,"--drain"))rails.d=x;
            else if(!strcmp(key,"--source"))rails.s=x;
            else if(!strcmp(key,"--body"))rails.b=x;
            else if(!strcmp(key,"--low"))low=x;
            else if(!strcmp(key,"--high"))high=x;
            else if(!strcmp(key,"--rise-ps"))rise=x;
            else if(!strcmp(key,"--fall-ps"))fall=x;
            else return 64;
        }
    }
    size_t n=strlen(bits);
    if(!n||strspn(bits,"01")!=n||n>(UINT64_MAX-1)/1000||!(rise>=3.33&&rise<=16.67)||!(fall>=3.33&&fall<=16.67))return 64;
    if(!cycles)cycles=mode==IDEAL_CLOCK?1:n;
    IdealMos m;
    IdealDrive d;
    if(!ideal_mos(&m,1,500.e-9,100.e-9,2.e-9,3.9,.045,.35)||
       !ideal_drive(&d,&m,rails,low,high,3.e9,1000,.5,rise*1.e-12,fall*1.e-12,mode,shape))return 64;
    size_t entries=ideal_bias_count(&d);
    if(!ideal_compile(&d,table,entries))return 65;
    uint64_t last=cycles*d.steps;
    WireHeader h={WIRE_PROTO_MAGIC,WIRE_PROTO_VERSION,(uint32_t)mode+4*(uint32_t)shape,0,d.steps,last,d.hz,d.dt};
    if(!wire_header_ok(&h)||!wire_binary(stdout))return 65;
    wire_header_order(&h);
    if(fwrite(&h,sizeof h,1,stdout)!=1)return 74;
    for(uint64_t base=0;base<=last;){
        size_t batch=last-base>=4095?4096:(size_t)(last-base)+1;
        for(size_t j=0;j<batch;j++){
            uint64_t step=base+j,k=step/d.steps;
            const IdealBias *q;
            if(!ideal_at(&d,table,entries,bits,n,step,&q))return 65;
            uint8_t bit=mode==IDEAL_CLOCK||(k<n&&bits[k]=='1');
            samples[j]=(WireSample){step,step*d.dt,q->pins.g,q->pins.d,q->pins.s,q->pins.b,bit,{0}};
            wire_sample_order(samples+j);
        }
        if(fwrite(samples,sizeof *samples,batch,stdout)!=batch)return 74;
        base+=batch;
    }
    return fflush(stdout)?74:0;
}
