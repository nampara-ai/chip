#ifndef WIRE_PROTO_H
#define WIRE_PROTO_H
#include <stdint.h>
#include <stddef.h>
#include <float.h>
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

#define WIRE_PROTO_MAGIC UINT32_C(0x57495245)
#define WIRE_PROTO_VERSION UINT32_C(1)

typedef struct {
    uint32_t magic,version,flags,_reserved;
    uint64_t steps_per_cycle,total_steps;
    double frequency_hz,dt_s;
} WireHeader;

typedef struct {
    uint64_t step;
    double time_s,v_gate,v_drain,v_source,v_body;
    uint8_t bit_val,_pad[7];
} WireSample;

_Static_assert(sizeof(WireHeader)==48&&offsetof(WireHeader,frequency_hz)==32,"WireHeader");
_Static_assert(sizeof(WireSample)==56&&offsetof(WireSample,bit_val)==48,"WireSample");
_Static_assert(DBL_MANT_DIG==53&&DBL_MAX_EXP==1024&&sizeof(double)==8,"binary64");

static inline bool wire_binary(FILE *f){
#ifdef _WIN32
    return _setmode(_fileno(f),_O_BINARY)!=-1;
#else
    return f!=NULL;
#endif
}

static inline bool wire_little(void){
    const uint16_t x=1;
    return *(const unsigned char *)&x==1;
}

static inline void wire_reverse(unsigned char *p,size_t n){
    for(size_t i=0;i<n/2;i++){
        unsigned char t=p[i];p[i]=p[n-i-1];p[n-i-1]=t;
    }
}

static inline void wire_order(void *data,size_t count,size_t width){
    if(!wire_little())for(size_t i=0;i<count;i++)wire_reverse((unsigned char *)data+i*width,width);
}

static inline void wire_header_order(WireHeader *h){
    wire_order(h,4,4);
    wire_order((unsigned char *)h+16,4,8);
}
static inline bool wire_write(WireHeader h){
    wire_header_order(&h);
    return fwrite(&h,sizeof h,1,stdout)==1;
}
static inline bool wire_read(WireHeader *h){
    if(!wire_binary(stdin)||!fread(h,sizeof *h,1,stdin))return false;
    wire_header_order(h);
    return true;
}
static inline void wire_sample_order(WireSample *s){wire_order(s,6,8);}

static inline bool wire_header_ok(const WireHeader *h){
    return h&&h->magic==WIRE_PROTO_MAGIC&&h->version==WIRE_PROTO_VERSION&&!h->_reserved&&
        !(h->flags&~UINT32_C(7))&&(h->flags&3)<3&&h->steps_per_cycle==1000&&h->total_steps&&
        h->total_steps<UINT64_MAX&&!(h->total_steps%1000)&&h->frequency_hz==3.e9&&h->dt_s==1./3.e12;
}

static inline bool wire_sample_ok(const WireHeader *h,const WireSample *s,uint64_t step){
    return s&&h&&s->step==step&&step<=h->total_steps&&s->bit_val<=1&&s->time_s==step*h->dt_s&&
        isfinite(s->v_gate)&&isfinite(s->v_drain)&&isfinite(s->v_source)&&isfinite(s->v_body)&&
        !memcmp(s->_pad,(uint8_t[7]){0},sizeof s->_pad);
}
#endif
