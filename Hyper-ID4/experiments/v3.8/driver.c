#define _POSIX_C_SOURCE 200809L
#include <time.h>
#include <stdlib.h>
#include <dlfcn.h>
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#ifdef INSPECT
static int instrument(const char *cmd) {
    const char *end=strstr(cmd," -o ");
    assert(end);
    const char *start=end;
    while(start>cmd && start[-1]!=' ')--start;
    char path[320]={0};
    assert(end-start>0 && (size_t)(end-start)<sizeof path);
    memcpy(path,start,(size_t)(end-start));
    FILE *f=fopen(path,"a");
    assert(f);
    fputs("\nunsigned view(uint64_t *t,uint32_t *x){"
          "if(!atomic_load(&id4_stream_bytes))return 0;"
          "for(unsigned j=0;j<WS_COUNT;++j){t[j]=ws_time(j);x[j]=ws_points[j].x;"
          "if(ws_slots[ws_find(x[j])]!=j+1)return 0;}"
          "t[WS_COUNT]=ws_lap;x[WS_COUNT]=ws_seed;return WS_COUNT;}"
          "\nvoid fault(unsigned m,int v){if(m==0)ws_points[1].delta+=v;"
          "if(m==1)ws_points[1].x^=1;"
          "if(m==2)ws_lap+=v;}\n",f);
    assert(fclose(f)==0);
    return system(cmd);
}
#define system instrument
#endif
#include "layer4/jit_compiler.c"
#ifdef INSPECT
#undef system
#endif

static Id4JitModule module;
static Id4Rom image;
static uint64_t ns(void) {
    struct timespec t;
    assert(!clock_gettime(CLOCK_MONOTONIC,&t));
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}

uint64_t prepare(const uint8_t *code,unsigned size,int exact) {
    assert(!module.ready);
    id4_rom_init(&image,code,size);
    uint64_t start=ns();
    assert(exact?jit_compile_exact(&module,&image):jit_compile_rom(&module,&image));
    return ns()-start;
}

void drop(void) {
    jit_free(&module);
}

void hint(uint64_t n,int expected) {
#ifdef V38
    assert(jit_expect_queries(&module,n)==expected);
#else
    (void)n;(void)expected;
#endif
}

uint64_t batch(unsigned count,const uint64_t *cycles,Id4State *states) {
    uint64_t start=ns();
    for(unsigned i=0;i<count;++i)module.fn(states+i,cycles[i]);
    return ns()-start;
}

void metrics(uint64_t *m) {
    m[0]=jit_evaluated_rounds(&module);
    m[1]=jit_evaluated_cycles(&module);
    m[2]=jit_edge_rounds(&module);
    m[3]=jit_edge_cycles(&module);
    m[4]=jit_stream_probes(&module);
    m[5]=jit_stream_history(&module);
    m[6]=jit_stream_bytes(&module);
    m[7]=jit_stream_build_ns(&module);
#ifdef V38
    m[8]=jit_stream_kind(&module);
#else
    m[8]=!!m[6];
#endif
}

#ifdef INSPECT
unsigned grid(uint64_t *t,uint32_t *x) {
    unsigned (*fn)(uint64_t *,uint32_t *);
    void *v=dlsym(module.dl_handle,"view");
    memcpy(&fn,&v,sizeof fn);
    assert(fn);
    return fn(t,x);
}
void damage(unsigned m,int v) {
    void (*fn)(unsigned,int);
    void *p=dlsym(module.dl_handle,"fault");
    memcpy(&fn,&p,sizeof fn);
    assert(fn);
    fn(m,v);
}
#endif
