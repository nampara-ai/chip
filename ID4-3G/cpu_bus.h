#ifndef CPU_BUS_H
#define CPU_BUS_H
#include "wire_proto.h"
#include "src/locked.h"
#include <errno.h>
#include <stdlib.h>
#include <inttypes.h>

enum { CPU_FLAG=0x494434, READ_TICK=105, RISE_TICK=250, FETCH_TICK=READ_TICK+RISE_TICK };
typedef struct {
    uint64_t step;
    double time_s,clock,reset,instr[8];
} CpuBusSample;
_Static_assert(sizeof(CpuBusSample)==96&&offsetof(CpuBusSample,instr)==32,"CpuBusSample");
typedef struct {uint8_t image[256],seen[256],from,to;} Rom;

static inline bool cycles_arg(const char *text,uint64_t *n){
    if(!text||!*text||strspn(text,"0123456789")!=strlen(text))return false;
    char *end;
    errno=0;
    uintmax_t k=strtoumax(text,&end,10);
    if(errno||*end||!k||k>(UINT64_MAX-1000)/1000)return false;
    *n=k;
    return true;
}
static inline bool load_rom(Rom *rom,const char *path){
    FILE *f=!strcmp(path,"-")?stdin:fopen(path,"rb");
    if(!f)return false;
    memset(rom,0,sizeof *rom);
    size_t n=fread(rom->image,1,256,f);
    int tail=fgetc(f);
    bool ok=n>0&&tail==EOF&&!ferror(f);
    if(f!=stdin&&fclose(f))ok=false;
    return ok;
}
static inline WireHeader bus_header(uint64_t cycles){
    return (WireHeader){WIRE_PROTO_MAGIC,WIRE_PROTO_VERSION,CPU_FLAG,0,1000,cycles*1000+FETCH_TICK,3e9,1./3e12};
}
static inline void bus_order(CpuBusSample *b){
    if(wire_little())return;
    for(size_t i=0;i<sizeof *b;i+=8)wire_reverse((unsigned char *)b+i,8);
}
static inline int phase_at(uint64_t step){
    return (int)((step%1000+1000-RISE_TICK)%1000);
}
static inline void address(Rom *rom,uint8_t pc){
    rom->from=rom->to;
    rom->to=rom->image[pc];
}
static inline CpuBusSample drive_bus(const Rom *rom,uint64_t step){
    int phase=phase_at(step);
    double reset=step<=400?1.:step>=425?0.:(double)(425-step)/25.;
    CpuBusSample b={step,step*(1./3e12),locked_core(phase),reset,{0}};
    double u=phase<=150?0.:phase>=175?1.:(phase-150.)/25.;
    if(phase<=READ_TICK)u=1.;
    for(int i=0;i<8;i++){
        int x=(rom->from>>i)&1,y=(rom->to>>i)&1;
        b.instr[i]=x+u*(y-x);
    }
    return b;
}
static inline bool valid_bus(const CpuBusSample *b,uint64_t step,Rom *r,unsigned pc){
    if(pc>=256)return false;
    if(phase_at(step)==READ_TICK+1)r->from=r->to;
    if(phase_at(step)==151){
        r->from=r->to;
        uint8_t value=0;
        for(int j=0;j<8;j++){
            unsigned x=(r->from>>j)&1;
            value|=(uint8_t)((x^(x!=b->instr[j]))<<j);
        }
        if(r->seen[pc]&&r->image[pc]!=value)return false;
        r->seen[pc]=1;
        r->image[pc]=r->to=value;
    }
    CpuBusSample ref=drive_bus(r,step);
    return !memcmp(b,&ref,sizeof ref);
}
#endif
