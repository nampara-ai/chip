#ifndef ID4_NODAL_H
#define ID4_NODAL_H
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include "../device/ideal.h"
typedef struct {int p; double width,length;} Geometry;
typedef struct {int i,j,k; double g,c;} Branch;
#ifdef V7_LAYOUT
typedef struct {int p,w,d,g,s,dg,ds,gs;} Device;
#include V7_LAYOUT
#else
#include "../circuits/id4.h"
#endif

typedef struct {double x,y,z,h,id,qd,qg,qs,w,dd,dg,ds,gd,gg,gs,sd,sg,ss;} Bias;
typedef struct {int dg,ds,gs;bool off;} Link;
typedef struct {
    double v[NC],load[NC],r[NC],q[NC],q0[NC],dx[NN?NN:1];
    double d[NC],u[NZ+1],l[NZ+1];
    int worst;
    Bias stamp[NF?NF:1];
    Link link[NF?NF:1];
    IdealMos models[ND?ND:1];
    double kcl,gauss,heat,peak,peak_q,input,work;
    uint64_t solves,updates;
} Circuit;

static int slot(int i,int j){
    if(i==j||i>=NN||j>=NN)return NZ;
    if(j<i)return slot(j,i);
    for(int k=head[i];k<head[i+1];k++)if(col[k]==j)return k;
    return -1;
}

static bool setup(Circuit *a,double cap,int matched){
    if(!isfinite(cap)||cap<0.||head[0]!=0||head[NN]!=NZ)return false;
    for(int i=0;i<NN;i++){
        if(head[i+1]<head[i]||head[i+1]>NZ)return false;
        for(int j=head[i];j<head[i+1];j++)
            if(col[j]>=NN||col[j]<=(j==head[i]?i:col[j-1]))return false;
    }
    memset(a,0,sizeof *a);
    for(int j=0;j<ND;j++){
        Geometry g=geometry[j];
        double width=matched?750.:g.p<0?1000.:500.,mu=matched?.03:g.p<0?.0225:.045;
        if(!ideal_mos(&a->models[j],g.p,g.width*width*1.e-9,g.length*100.e-9,2.e-9,3.9,mu,.35))return false;
    }
    for(int j=0;j<NF;j++){
        int w=net[j].w,d=net[j].d,g=net[j].g,s=net[j].s;
        if(w<0||w>=ND||d<0||d>=NC||g<0||g>=NC||s<0||s>=NC)return false;
#ifndef V7_COMPACT_LAYOUT
        if(net[j].p!=geometry[w].p)return false;
#endif
        Link k={slot(d,g),slot(d,s),slot(g,s),true};
        if(k.dg<0||k.ds<0||k.gs<0)return false;
        a->link[j]=k;
        a->stamp[j].x=NAN;
        if(d<NN)a->load[d]+=cap*geometry[w].width;
        if(s<NN)a->load[s]+=cap*geometry[w].width;
    }
    for(int i=0;i<NR;i++){
        Branch b=branches[i];
        if(b.i<0||b.i>=NC||b.j<0||b.j>=NC||b.k<0||b.k!=slot(b.i,b.j))return false;
    }
    for(int i=0;i<NC;i++)a->v[i]=initial[i];
    return true;
}

static bool update(Circuit *a,int j,double h){
    Bias *b=a->stamp+j;
    double x=a->v[net[j].d],y=a->v[net[j].g],z=a->v[net[j].s];
    if(b->x==x&&b->y==y&&b->z==z&&b->h==h)return true;
    const IdealMos *m=&a->models[net[j].w];
    IdealPins in={y,x,z,0.};
    IdealPoint t;
    IdealMatrix c;
    if(!ideal_eval(m,in,&t)||(t.overdrive>0.&&!ideal_charge_gradient(m,in,&c)))return false;
    a->link[j].off=t.overdrive<=0.;
    if(a->link[j].off){
        b->x=x;b->y=y;b->z=z;b->h=h;
        return true;
    }
    double d=t.dId.d*1e3,g=t.dId.g*1e3,s=t.dId.s*1e3;
    *b=(Bias){x,y,z,h,t.dc.d*1e3,t.q.d*1e15,t.q.g*1e15,t.q.s*1e15,t.heat*1e3,
        d+h*(c.d.d*1e15),g+h*(c.d.g*1e15),s+h*(c.d.s*1e15),
        h*(c.g.d*1e15),h*(c.g.g*1e15),h*(c.g.s*1e15),
        h*(c.s.d*1e15)-d,h*(c.s.g*1e15)-g,h*(c.s.s*1e15)-s};
    return true;
}

static inline void cross(Circuit *a,int i,int j,int k,double ij,double ji){
    if(i==j){if(i<NN)a->d[i]+=ij+ji;return;}
    if(k<0||k>=NZ)return;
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
    for(int j=0;j<NF;j++)failed|=!update(a,j,h);
    if(failed)return false;
    for(int j=0;j<NF;j++){
        if(a->link[j].off)continue;
        const Bias *b=a->stamp+j;
        int d=net[j].d,g=net[j].g,s=net[j].s;
        a->r[d]+=b->id;a->r[s]-=b->id;
        a->q[d]+=b->qd;a->q[g]+=b->qg;a->q[s]+=b->qs;
        heat+=b->w;
        a->d[d]+=b->dd;a->d[g]+=b->gg;a->d[s]+=b->ss;
        cross(a,d,g,a->link[j].dg,b->dg,b->gd);
        cross(a,d,s,a->link[j].ds,b->ds,b->sd);
        cross(a,g,s,a->link[j].gs,b->gs,b->sg);
    }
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
            int t=head[k],limit=head[k+1];
            for(int p=j+1;p<end;p++){
                while(t<limit&&col[t]<col[p])t++;
                if(t==limit||col[t]!=col[p])return false;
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
            a->input=a->work=0.;
            for(int i=0;i<NC;i++){
                if(i>VDD)a->input+=a->v[i]*a->r[i];
                a->work+=a->v[i]*(a->q[i]-a->q0[i]);
                a->q0[i]=a->q[i];
            }
            if(!isfinite(a->work)||!isfinite(a->input))return false;
            a->updates++;
            return true;
        }
        if(!eliminate(a))return false;
        double m=.3;
        for(int i=0;i<NN;i++)if(fabs(a->dx[i])>m)m=fabs(a->dx[i]);
        double scale=.3/m;
        for(int i=0;i<NN;i++)a->v[i]+=a->dx[i]*scale;
    }
    return false;
}
#endif
