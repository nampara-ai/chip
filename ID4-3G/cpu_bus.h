#ifndef CPU_BUS_H
#define CPU_BUS_H
#include "wire_proto.h"
#include "src/locked.h"
#include "src/args.h"

enum { CPU_FLAG=0x494434, READ_TICK=105, RISE_TICK=250, FETCH_TICK=READ_TICK+RISE_TICK };
typedef struct {
    uint64_t step;
    double time_s,clock,reset,instr[8];
} CpuBusSample;
_Static_assert(sizeof(CpuBusSample)==96&&offsetof(CpuBusSample,instr)==32,"CpuBusSample");
typedef struct {uint8_t image[256],seen[256],from,to;} Rom;

#define CPU_CYCLE_LIMIT ((UINT64_MAX-1000)/1000)
static inline bool cycles_arg(const char *text,uint64_t *n){
    return count_arg(text,n,CPU_CYCLE_LIMIT);
}
static inline bool load_rom(Rom *rom,const char *path){
    FILE *f=!strcmp(path,"-")?stdin:fopen(path,"rb");
    if(!f)return false;
    memset(rom,0,sizeof *rom);
    size_t n=fread(rom->image,1,256,f);
    bool ok=n>0&&fgetc(f)==EOF&&!ferror(f);
    if(f!=stdin&&fclose(f))ok=false;
    return ok;
}
static inline WireHeader bus_header(uint64_t cycles){
    return (WireHeader){WIRE_PROTO_MAGIC,WIRE_PROTO_VERSION,CPU_FLAG,0,1000,cycles*1000+FETCH_TICK,3e9,1./3e12};
}
static inline void bus_order(CpuBusSample *b){wire_order(b,sizeof *b/8,8);}
static inline int phase_at(uint64_t step){
    int p=(int)(step%1000)-RISE_TICK;
    return p<0?p+1000:p;
}
static inline void address(Rom *rom,uint8_t pc){
    rom->from=rom->to;
    rom->to=rom->image[pc];
}
static inline CpuBusSample drive_bus(const Rom *rom,uint64_t step){
    int phase=phase_at(step);
    double reset=step<=400?1.:step>=425?0.:(double)(425-step)/25.;
    CpuBusSample b={step,step*(1./3e12),locked_core(phase),reset,{0}};
    double u=phase<=READ_TICK||phase>=175?1.:phase<=150?0.:(phase-150.)/25.;
    double edge[2][2]={{0.,u},{1.-u,1.}};
    for(int i=0;i<8;i++)b.instr[i]=edge[(rom->from>>i)&1][(rom->to>>i)&1];
    return b;
}
static inline bool valid_bus(const CpuBusSample *b,uint64_t step,Rom *r,unsigned pc){
    if(pc>=256)return false;
    int phase=phase_at(step);
    if(phase==READ_TICK+1)r->from=r->to;
    if(phase==151){
        uint8_t value=r->from=r->to;
        for(int j=0;j<8;j++)if(b->instr[j]!=((r->from>>j)&1))value^=1u<<j;
        if(r->seen[pc]&&r->image[pc]!=value)return false;
        r->seen[pc]=1;
        r->image[pc]=r->to=value;
    }
    CpuBusSample ref=drive_bus(r,step);
    return !memcmp(b,&ref,sizeof ref);
}
#endif
