#ifndef ID4_NODAL_H
#define ID4_NODAL_H
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include "../device/ideal.h"
typedef struct {int p,w,d,g,s,dg,ds,gs;} Device;
#ifdef V7_LAYOUT
typedef struct {int p; double width,length;} Geometry;
typedef struct {int i,j,k; double g,c;} Branch;
#include V7_LAYOUT
#else
#include "../circuits/id4.h"
#endif

typedef struct {
    double x,y,z;
    double id,qd,qg,qs,w;
    double qdd,qdg,qds,qgd,qgg,qgs,qsd,qsg,qss;
    double idd,idg,ids;
} Bias;
typedef struct {
#ifdef V7_LAYOUT
    double v[NC],last[NC],load[NC],r[NC],q[NC],q0[NC],dx[NN?NN:1];
#else
    double v[NC],last[NC],load[NC],r[NC],q[NC],q0[NC],dx[NN];
#endif
    double d[NC],u[NZ+1],l[NZ+1];
    int worst;
#ifdef V7_LAYOUT
    Bias stamp[NF?NF:1];
    IdealMos models[ND?ND:1];
#else
    Bias stamp[NF];
    IdealMos mos[2][16];
#endif
    double kcl,gauss,heat,peak,peak_q;
    uint64_t solves,updates;
} Circuit;

static bool setup(Circuit *a,double cap,int matched){
    memset(a,0,sizeof *a);
#ifdef V7_LAYOUT
    for(int j=0;j<ND;j++){
        Geometry g=geometry[j];
        double width=matched?750.:(g.p<0?1000.:500.);
        double mu=matched?.03:(g.p<0?.0225:.045);
        if(!ideal_mos(&a->models[j],g.p,g.width*width*1.e-9,g.length*100.e-9,2.e-9,3.9,mu,.35))return false;
    }
#else
    for(int k=0;k<2;k++)for(int w=1;w<16;w++){
        double width=matched?750.:(k?1000.:500.);
        double mu=matched?.03:(k?.0225:.045);
        if(!ideal_mos(&a->mos[k][w],k?-1:1,w*width*1.e-9,100.e-9,2.e-9,3.9,mu,.35))return false;
    }
#endif
    for(int j=0;j<NF;j++){
        const Device *e=net+j;
#ifdef V7_LAYOUT
        if(e->w>=ND||e->w<0||geometry[e->w].p!=e->p)return false;
        double units=geometry[e->w].width;
        a->stamp[j].x=NAN;
        if(e->d<NN)a->load[e->d]+=cap*units;
        if(e->s<NN)a->load[e->s]+=cap*units;
#else
        if(e->w>=16||e->w<=0)return false;
        a->stamp[j].x=NAN;
        if(e->d<NN)a->load[e->d]+=cap*e->w;
        if(e->s<NN)a->load[e->s]+=cap*e->w;
#endif
    }
    memcpy(a->v,initial,sizeof a->v);
    memcpy(a->last,initial,sizeof a->v);
    return true;
}

static bool update(Bias *b,const Device *f,const Circuit *a){
    double x=a->v[f->d],y=a->v[f->g],z=a->v[f->s];
    if(b->x==x&&b->y==y&&b->z==z)return true;
#ifdef V7_LAYOUT
    const IdealMos *m=&a->models[f->w];
#else
    const IdealMos *m=&a->mos[f->p<0][f->w];
#endif
    IdealPins in={y,x,z,0.};
    IdealPoint t;
    IdealMatrix c={0};
    if(!ideal_eval(m,in,&t))return false;
    if(t.overdrive>0.&&!ideal_charge_gradient(m,in,&c))return false;
    *b=(Bias){x,y,z,t.dc.d*1e3,t.q.d*1e15,t.q.g*1e15,t.q.s*1e15,t.heat*1e3,
        c.d.d*1e15,c.d.g*1e15,c.d.s*1e15,c.g.d*1e15,c.g.g*1e15,c.g.s*1e15,c.s.d*1e15,c.s.g*1e15,c.s.s*1e15,
        t.dId.d*1e3,t.dId.g*1e3,t.dId.s*1e3};
    return true;
}

static inline void cross(Circuit *a,int i,int j,int k,double ij,double ji){
#ifdef V7_LAYOUT
    if(i==j){if(i<NN)a->d[i]+=ij+ji;return;}
    if(k<0||k>=NZ)return;
#endif
    if(k==NZ)return;
    if(i<j){a->u[k]+=ij;a->l[k]+=ji;}
    else {a->u[k]+=ji;a->l[k]+=ij;}
}

static bool assemble_id4(Circuit *a,double h){
    memset(a->r,0,sizeof a->r);
    memset(a->q,0,sizeof a->q);
    memset(a->u,0,sizeof a->u);
    memset(a->l,0,sizeof a->l);
    for(int i=0;i<NC;i++)a->d[i]=a->load[i]*h;
    double heat=0.;
    int failed=0;
#ifdef _OPENMP
#pragma omp parallel for schedule(static) reduction(|:failed) num_threads(4)
#endif
    for(int j=0;j<NF;j++)failed|=!update(&a->stamp[j],&net[j],a);
    if(failed)return false;
    for(int j=0;j<NF;j++){
        const Device *e=net+j;
        const Bias *b=a->stamp+j;
        int d=e->d,g=e->g,s=e->s;
        a->r[d]+=b->id;a->r[s]-=b->id;
        a->q[d]+=b->qd;a->q[g]+=b->qg;a->q[s]+=b->qs;
        heat+=b->w;
        a->d[d]+=b->idd+h*b->qdd;
        a->d[g]+=h*b->qgg;
        a->d[s]+=h*b->qss-b->ids;
        cross(a,d,g,e->dg,b->idg+h*b->qdg,h*b->qgd);
        cross(a,d,s,e->ds,b->ids+h*b->qds,h*b->qsd-b->idd);
        cross(a,g,s,e->gs,h*b->qgs,h*b->qsg-b->idg);
    }
#ifdef V7_LAYOUT
    for(int j=0;j<NR;j++){
        const Branch *b=branches+j;
        int x=b->i,y=b->j;
        double v=a->v[x]-a->v[y],i=b->g*v,q=b->c*v,t=b->g+b->c*h;
        a->r[x]+=i;a->r[y]-=i;
        a->q[x]+=q;a->q[y]-=q;
        heat+=i*v;
        a->d[x]+=t;a->d[y]+=t;
        cross(a,x,y,b->k,-t,-t);
    }
#endif
    a->heat=heat;
    double peak=0.,sum=0.;
    for(int i=0;i<NN;i++){
        double u=a->load[i]*a->v[i];
        a->q[i]+=u;
        a->q[GND]-=u;
    }
    for(int i=0;i<NC;i++){
        a->r[i]+=(a->q[i]-a->q0[i])*h;
        if(!isfinite(a->r[i])||!isfinite(a->q[i]))return false;
        if(i<NN&&fabs(a->r[i])>peak){peak=fabs(a->r[i]);a->worst=i;}
        sum+=a->q[i];
    }
    a->kcl=peak;
    a->gauss=fabs(sum);
    return isfinite(heat);
}

static bool eliminate(Circuit *a){
    double *d=a->d,*u=a->u,*l=a->l,*x=a->dx;
    for(int i=0;i<NN;i++)x[i]=-a->r[i];
    for(int i=0;i<NN;i++){
        int begin=head[i],end=head[i+1];
        if(!isfinite(d[i])||fabs(d[i])<1e-18)return false;
        double z=d[i]=1./d[i];
        for(int j=begin;j<end;j++){
            double v=l[j]*z,w=u[j]*z;
            if(v==0.&&w==0.)continue;
            int k=col[j];
            d[k]-=v*u[j];
            x[k]-=v*x[i];
            int r=scatter_start[j];
            for(int p=j+1;p<end;p++){
                int t=scatter[r++];
                u[t]-=v*u[p];
                l[t]-=w*l[p];
            }
        }
    }
    for(int i=NN-1;i>=0;i--){
        double v=x[i];
        for(int j=head[i];j<head[i+1];j++)v-=u[j]*x[col[j]];
        x[i]=v*d[i];
        if(!isfinite(x[i]))return false;
    }
    return true;
}
static bool id4_solve(Circuit *a,double h){
    for(int j=0;j<24;j++){
        a->solves++;
        if(!assemble_id4(a,h))return false;
        if(a->kcl<=5.e-10){
            a->peak=fmax(a->peak,a->kcl);
            a->peak_q=fmax(a->peak_q,a->gauss);
            memcpy(a->q0,a->q,sizeof a->q);
            memcpy(a->last,a->v,sizeof a->v);
            a->updates++;
            return true;
        }
        if(!eliminate(a))return false;
        double m=.3;
        for(int i=0;i<NN;i++)m=fmax(m,fabs(a->dx[i]));
        double scale=.3/m;
        for(int i=0;i<NN;i++)a->v[i]+=a->dx[i]*scale;
    }
    return false;
}
#endif
