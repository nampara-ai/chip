#ifndef FOUNDRY_NODE_H
#define FOUNDRY_NODE_H
#include <stdbool.h>
#include <stddef.h>

#if __has_include(<node_api.h>)
#include <node_api.h>
#else
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef struct napi_ref__ *napi_ref;
typedef napi_value (*napi_callback)(napi_env,napi_callback_info);
typedef void (*napi_finalize)(napi_env,void *,void *);
extern int napi_get_cb_info(napi_env,napi_callback_info,size_t *,napi_value *,napi_value *,void **);
extern int napi_is_buffer(napi_env,napi_value,bool *);
extern int napi_get_buffer_info(napi_env,napi_value,void **,size_t *);
extern int napi_create_function(napi_env,const char *,size_t,napi_callback,void *,napi_value *);
extern int napi_add_finalizer(napi_env,napi_value,void *,napi_finalize,void *,napi_ref *);
extern int napi_throw_error(napi_env,const char *,const char *);
#endif
#endif
