#include "wire_proto.h"
#include "device/ideal.h"
#include "src/args.h"

static WireSample samples[4096];
static IdealBias table[4000];

int main(int argc,char **argv){
    const char *bits="1011";
    int mode=IDEAL_RZ,shape=IDEAL_LINEAR;
    double low=0.,high=1.,rise=5.,fall=5.;
    IdealPins rails={0.,1.,0.,0.};
    uint64_t cycles=0;
    const Option options[]={
        {"--bits",.text=&bits},{"--cycles",.count=&cycles,.limit=(UINT64_MAX-1)/1000},
        {"--mode",.choice=&mode,.labels={"rz","nrz","clk"}},
        {"--edge",.choice=&shape,.labels={"linear","cosine"}},
        {"--drain",.real=&rails.d},{"--source",.real=&rails.s},{"--body",.real=&rails.b},
        {"--low",.real=&low},{"--high",.real=&high},
        {"--rise-ps",.real=&rise},{"--fall-ps",.real=&fall},{0}
    };
    if(!parse_args(argc,argv,options))return 64;
    size_t n=strspn(bits,"01");
    if(!n||bits[n]||n>(UINT64_MAX-1)/1000||!(rise>=3.33&&rise<=16.67)||!(fall>=3.33&&fall<=16.67))return 64;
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
