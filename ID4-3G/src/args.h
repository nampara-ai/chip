#ifndef ID4_ARGS_H
#define ID4_ARGS_H
#include <errno.h>
#include <inttypes.h>
#include <math.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

static inline bool count_arg(const char *s,uint64_t *out,uint64_t limit){
    if(!s||!*s||s[strspn(s,"0123456789")])return false;
    errno=0;
    uintmax_t x=strtoumax(s,NULL,10);
    if(errno||x>UINT64_MAX||(limit&&(!x||x>limit)))return false;
    *out=(uint64_t)x;
    return true;
}

static inline bool unsigned_arg(const char *s,uint64_t *out){return count_arg(s,out,0);}
static inline bool real_arg(const char *s,double *out){
    char *end;
    errno=0;
    double x=strtod(s,&end);
    if(s==end||*end||errno||!isfinite(x))return false;
    *out=x;
    return true;
}

#if defined(__unix__) || defined(__APPLE__)
#include <sys/stat.h>
static inline bool same_file(const char *out,const char *in){
    struct stat x,y;
    if(!strcmp(out,in))return true;
    if(!strcmp(out,"-")||stat(out,&x))return false;
    if(!strcmp(in,"-")?fstat(0,&y):stat(in,&y))return false;
    return x.st_dev==y.st_dev&&x.st_ino==y.st_ino;
}
#else
static inline bool same_file(const char *out,const char *in){return !strcmp(out,in);}
#endif

typedef struct {
    const char *name;
    const char **text;
    bool *flag,clear;
    double *real,*unit;
    uint64_t *count,limit;
    uint32_t *small;
    int *choice;
    const char *labels[3];
} Option;

static inline bool parse_args(int argc,char **argv,const Option *options){
    for(int i=1;i<argc;i++){
        const Option *o=options;
        while(o->name&&strcmp(o->name,argv[i]))o++;
        if(!o->name)return false;
        if(o->flag){*o->flag=!o->clear;continue;}
        if(++i>=argc)return false;
        const char *s=argv[i];
        if(o->text)*o->text=s;
        else if(o->choice){
            int j=0;
            while(j<3&&o->labels[j]&&strcmp(o->labels[j],s))j++;
            if(j==3||!o->labels[j])return false;
            *o->choice=j;
        }else if(o->real){
            if(!real_arg(s,o->real))return false;
        }else if(o->unit){
            char *end;
            double x=strtod(s,&end);
            if(s==end||*end||!(x>=0.&&x<=1.))return false;
            *o->unit=x;
        }else{
            uint64_t n;
            if(!count_arg(s,&n,o->limit))return false;
            if(o->count)*o->count=n;
            else if(o->small&&n<=UINT32_MAX)*o->small=(uint32_t)n;
            else return false;
        }
    }
    return true;
}
#endif
