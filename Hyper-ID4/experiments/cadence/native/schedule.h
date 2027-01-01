#ifndef CADENCE_SCHEDULE_H
#define CADENCE_SCHEDULE_H
#include <stddef.h>
#include <stdint.h>

enum { LANES=16, HEADER=16, STRIDE=8, WORDS=HEADER+STRIDE*LANES, IMAGE=7+16*16 };
typedef struct {
    int signal,dispatch,selected,admit,edge,adjust,flux;
    int value[16][16],prefix[16][17];
} Cost;
int initialize(Cost *,const uint8_t *,size_t);
int schedule(const Cost *,double *,size_t);
#endif
