#include "node.h"
#include "plan.h"
#include <stdlib.h>
#include <string.h>

static napi_value fail(napi_env e,const char *msg){
    napi_throw_error(e,"FOUNDRY",msg);
    return NULL;
}
static void destroy(napi_env e,void *data,void *hint){
    (void)e;(void)hint;
    release_plan(data);
}
static napi_value invoke(napi_env e,napi_callback_info info){
    size_t argc=1,n=0;
    napi_value arg,fn;
    void *data=NULL,*buf=NULL;
    bool ok=false;
    if(napi_get_cb_info(e,info,&argc,&arg,NULL,&data)||argc!=1||
       napi_is_buffer(e,arg,&ok)||!ok||napi_get_buffer_info(e,arg,&buf,&n))return fail(e,"expected buffer");
    if(data){
        if(!buf||n!=PACKET)return fail(e,"invalid packet");
        uint8_t copy[PACKET];
        memcpy(copy,buf,n);
        const char *why=execute(data,copy,n);
        if(!why)memcpy(buf,copy,n);
        return why?fail(e,why):arg;
    }
    if(!buf||n<HEADER||n>HEADER+256*STRIDE)return fail(e,"invalid plan length");
    uint8_t *image=malloc(n);
    if(!image)return fail(e,"plan allocation");
    memcpy(image,buf,n);
    Plan *p=load_plan(image,n);
    free(image);
    if(!p)return fail(e,"invalid plan image");
    if(napi_create_function(e,"query",5,invoke,p,&fn)||napi_add_finalizer(e,fn,p,destroy,NULL,NULL)){
        release_plan(p);
        return fail(e,"plan initialization");
    }
    return fn;
}
napi_value napi_register_module_v1(napi_env e,napi_value exports){
    (void)exports;
    napi_value fn;
    if(napi_create_function(e,"load",4,invoke,NULL,&fn))return fail(e,"module initialization");
    return fn;
}
