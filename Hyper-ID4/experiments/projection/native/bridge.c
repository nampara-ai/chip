#include "bridge.h"
#include <stdlib.h>

struct ProjectedPlan {
    Id4Prefix prefix;
    size_t n,m;
    Dispatch *fallback;
    Id4State *trial;
    Id4Port *ports;
    uint64_t *counts;
};

void projected_free(ProjectedPlan *p){
    if(!p)return;
    dispatch_free(p->fallback);
    free(p->trial);
    free(p->ports);
    free(p->counts);
    free(p);
}

ProjectedPlan *projected_new(const ProjectionImage *img){
    if(!img||!img->prefix||!img->rom||!img->devices||img->devices>64||img->links>512)return NULL;
    ProjectedPlan *p=calloc(1,sizeof *p);
    if(!p)return NULL;
    p->n=img->devices;
    p->m=img->links;
    p->prefix=img->prefix;
    p->trial=malloc(p->n*sizeof *p->trial);
    p->ports=malloc(p->n*sizeof *p->ports);
    p->counts=p->m?malloc(p->m*sizeof *p->counts):NULL;
    Id4Rom roms[64];
    for(size_t i=0;i<p->n;i++)id4_rom_init(roms+i,img->rom[i],256);
    p->fallback=dispatch_compile(roms,img->dev,p->n,img->wires,p->m,DISPATCH_AUTO);
    if(!p->trial||!p->ports||(p->m&&!p->counts)||!p->fallback){
        projected_free(p);
        return NULL;
    }
    return p;
}

bool projected_run(ProjectedPlan *p,Id4Port *ports,size_t n,uint64_t limit,uint64_t window,ProjectionLog *out){
    if(!p||!ports||!out||!window||n!=p->n)return false;
    ProjectionLog r={0};
    for(size_t i=0;i<n;i++){
        if(ports[i].state.flags>15)return false;
        p->trial[i]=ports[i].state;
    }
    r.accepted=p->prefix(p->trial,p->n,p->counts,p->m,limit,&r.block);
    if(r.accepted){
        if(r.block.elapsed>limit)return false;
        r.elapsed=r.block.elapsed;
        for(size_t i=0;i<p->m;i++)r.routed+=p->counts[i];
    }
    for(size_t i=0;i<n;i++)p->ports[i]=(Id4Port){.state=p->trial[i]};
    if(r.elapsed<limit){
        if(!dispatch_run(p->fallback,p->ports,n,limit-r.elapsed,window,&r.tail))return false;
        r.elapsed+=r.tail.elapsed;
        if(r.tail.routed>UINT64_MAX-r.routed)return false;
        r.routed+=r.tail.routed;
    }
    memcpy(ports,p->ports,n*sizeof *ports);
    *out=r;
    return true;
}
