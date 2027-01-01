#include "calendar.hpp"
#include <memory>
extern "C" {
#include "../../foundry/native/node.h"
}

namespace {
using strata::Engine;
using strata::require;
void destroy(napi_env,void* p,void*){
    delete static_cast<Engine*>(p);
}
napi_value invoke(napi_env env,napi_callback_info info){
    try{
        size_t argc=2,n=0;
        napi_value arg[2],fn;
        bool ok=false;
        void* data=nullptr;
        void* bytes=nullptr;
        require(!napi_get_cb_info(env,info,&argc,arg,nullptr,&data)&&argc==1&&
                !napi_is_buffer(env,arg[0],&ok)&&ok&&!napi_get_buffer_info(env,arg[0],&bytes,&n)&&bytes);
        if(data){
            auto& engine=*static_cast<Engine*>(data);
            require(n==engine.packet.size()*sizeof(std::int32_t));
            std::memcpy(engine.packet.data(),bytes,n);
            engine.run();
            std::memcpy(bytes,engine.packet.data(),n);
            return arg[0];
        }
        auto* p=static_cast<unsigned char*>(bytes);
        if(n<sizeof source||std::memcmp(p,source,sizeof source))throw std::runtime_error("rebuild stale guest tables");
        auto plan=std::make_unique<Engine>(strata::Reader{p+sizeof source,n-sizeof source});
        require(!napi_create_function(env,"run",3,invoke,plan.get(),&fn)&&
                !napi_add_finalizer(env,fn,plan.get(),destroy,nullptr,nullptr));
        plan.release();
        return fn;
    }catch(const std::exception& error){
        napi_throw_error(env,"STRATA",error.what());
        return nullptr;
    }
}
}
extern "C" napi_value napi_register_module_v1(napi_env env,napi_value){
    napi_value fn;
    if(napi_create_function(env,"compile",7,invoke,nullptr,&fn)){
        napi_throw_error(env,"STRATA","native load failed");
        return nullptr;
    }
    return fn;
}
