#include "../../foundry/native/node.h"
#include "schedule.h"
#include "verified.h"
_Static_assert(sizeof verified==IMAGE&&sizeof source>=IMAGE,"invalid build");
#include <stdlib.h>
#include <string.h>

static napi_value fail(napi_env e,const char *reason){
    napi_throw_error(e,"CADENCE",reason);
    return NULL;
}
static void destroy(napi_env e,void *data,void *hint){
    (void)e;(void)hint;
    free(data);
}
static napi_value invoke(napi_env e,napi_callback_info info){
    size_t argc=1,n=0;
    napi_value arg,fn;
    void *data=NULL,*buf=NULL;
    bool ok=false;
    if(napi_get_cb_info(e,info,&argc,&arg,NULL,&data)||argc!=1||napi_is_buffer(e,arg,&ok)||
       !ok||napi_get_buffer_info(e,arg,&buf,&n)||!buf)return fail(e,"expected buffer");
    if(data){
        double io[WORDS];
        if(n!=sizeof io)return fail(e,"packet size");
        memcpy(io,buf,n);
        int r=schedule(data,io,WORDS);
        if(r<0)return fail(e,"invalid packet");
        if(!r)return fail(e,"event budget exhausted");
        memcpy(buf,io,n);
        return arg;
    }
    if(n!=sizeof source||memcmp(buf,source,n))return fail(e,"rebuild stale guest tables");
    Cost *cost=malloc(sizeof *cost);
    if(!cost||!initialize(cost,verified,sizeof verified)){
        free(cost);
        return fail(e,"invalid cost image");
    }
    if(napi_create_function(e,"schedule",8,invoke,cost,&fn)||napi_add_finalizer(e,fn,cost,destroy,NULL,NULL)){
        free(cost);
        return fail(e,"plan initialization");
    }
    memcpy(buf,verified,sizeof verified);
    return fn;
}
napi_value napi_register_module_v1(napi_env e,napi_value exports){
    (void)exports;
    napi_value fn;
    if(napi_create_function(e,"load",4,invoke,NULL,&fn))return fail(e,"module initialization");
    return fn;
}
