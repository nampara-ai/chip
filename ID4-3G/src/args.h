#ifndef ID4_ARGS_H
#define ID4_ARGS_H
#include <errno.h>
#include <inttypes.h>
#include <math.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

static inline bool unsigned_arg(const char *s,uint64_t *out){
    if(!s||!*s||strspn(s,"0123456789")!=strlen(s))return false;
    errno=0;
    uintmax_t x=strtoumax(s,NULL,10);
    if(errno||x>UINT64_MAX)return false;
    *out=(uint64_t)x;
    return true;
}

static inline bool real_arg(const char *s,double *out){
    char *end;
    errno=0;
    double x=strtod(s,&end);
    if(s==end||*end||errno||!isfinite(x))return false;
    *out=x;
    return true;
}
#endif
