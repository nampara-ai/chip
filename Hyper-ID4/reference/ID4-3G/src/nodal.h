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

#ifdef V7_BANK
#define V7_SOURCE(i) (net[i].w==3?GND+(net[i].s&1):net[i].s)
#define V7_MODEL(i) (net[i].w==3?net[i].s/2:V7_BANK+net[i].w)
#else
#define V7_SOURCE(i) net[i].s
#define V7_MODEL(i) net[i].w
#endif

typedef struct {double id,qd,qg,qs,w,dd,dg,ds,gd,gg,gs,sd,sg,ss;} Bias;
enum {SLOT_BITS=NZ<=32767?16:32};
typedef struct {signed int dg:SLOT_BITS,ds:SLOT_BITS,gs:SLOT_BITS;unsigned int off:1,s:NC<=32768?15:31;} Link;
typedef struct {
    double last[NC],v[NC],load[NC],r[NC],q[NC],q0[NC];
    union {double dx[NN?NN:1],dc[NC];bool changed[NC];};
    double d[NC],l[NZ+1];
#ifdef V7_SYMBOLIC
    int16_t row[NN+1],column[NZ+1];
    union { double u[NZ+1]; struct V7Edge {int16_t to,next;} edge[NZ+1]; };
#else
    double u[NZ+1];
#endif
    bool fresh;
#if defined(V7_PATHS) && (defined(__GNUC__) || defined(__clang__))
#define V7_WALK
    uint16_t first[32];
    uint8_t path[NZ];
    uint32_t mask[V7_PATHS];
#endif
    int worst;
    Bias stamp[NF?NF:1];
    Link link[NF?NF:1];
    IdealMos models[ND?ND:1];
    double norm,slope,kcl,gauss,heat,peak,peak_q,input,work;
    uint64_t solves,updates;
} Circuit;

#ifdef V7_SYMBOLIC
#define V7_INDEX(a) const int16_t *head=(a)->row,*col=(a)->column
static bool join(Circuit *a,int i,int j){
    if(i<0||j<0)return false;
    if(i==j||i>=NN||j>=NN)return true;
    if(i>j)return join(a,j,i);
    int16_t *p=a->row+i;
    while(*p&&a->edge[*p].to<j)p=&a->edge[*p].next;
    if(a->edge[*p].to==j)return true;
    if(a->row[NN]==NZ)return false;
    a->edge[++a->row[NN]]=(struct V7Edge){j,*p};
    *p=a->row[NN];
    return true;
}
static bool symbolic(Circuit *a){
    for(int t=0;t<NF;t++){
        int d=net[t].d,g=net[t].g,s=V7_SOURCE(t);
        if(!join(a,d,g)||!join(a,d,s)||!join(a,g,s))return false;
    }
    int k=0;
    for(int i=0;i<NN;i++){
        int e=a->row[i],parent=a->edge[e].to;
        a->row[i]=k;
        for(;e;e=a->edge[e].next)
            if(!join(a,parent,a->column[k++]=a->edge[e].to))return false;
    }
    return k==NZ;
}
#else
#define V7_INDEX(a) (void)(a)
#endif

static int slot(const Circuit *a,int i,int j){
    V7_INDEX(a);
    if(i==j||i>=NN||j>=NN)return NZ;
    if(j<i)return slot(a,j,i);
    for(int k=head[i];k<head[i+1];k++)if(col[k]==j)return k;
    return -1;
}

#ifndef V7_INITIAL
#define V7_INITIAL(i) initial[i]
#endif

static bool setup(Circuit *a,double cap,int matched){
    if(!isfinite(cap)||cap<0.)return false;
    memset(a,0,sizeof *a);
#ifdef V7_SYMBOLIC
    if(!symbolic(a))return false;
#endif
    V7_INDEX(a);
    if(head[0]!=0||head[NN]!=NZ)return false;
    for(int i=0;i<NN;i++){
        if(head[i+1]<head[i]||head[i+1]>NZ)return false;
        for(int j=head[i];j<head[i+1];j++)
            if(col[j]>=NN||col[j]<=(j==head[i]?i:col[j-1]))return false;
    }
#ifdef V7_WALK
    int n=0;
    for(int width=0;width<32;width++){
        int start=a->first[width]=n;
        for(int i=0;i<NN;i++){
            if(head[i+1]-head[i]>32)return false;
            int j=head[i+1]-1-width;
            if(j<head[i])continue;
            int k=col[j],r=start;
            uint32_t bits=0;
            for(int t=head[k],p=j+1;p<head[i+1];p++){
                while(t<head[k+1]&&col[t]!=col[p])t++;
                if(t==head[k+1]||t-head[k]>=32)return false;
                bits|=UINT32_C(1)<<(t-head[k]);
            }
            while(r<n&&a->mask[r]!=bits)r++;
            if(r==V7_PATHS||r-start>255)return false;
            if(r==n)a->mask[n++]=bits;
            a->path[j]=r-start;
        }
    }
    if(n!=V7_PATHS)return false;
#endif
    a->slope=NAN;
    for(int j=0;j<ND;j++){
        Geometry g=geometry[j];
        double width=matched?750.:g.p<0?1000.:500.,mu=matched?.03:g.p<0?.0225:.045;
        if(!ideal_mos(&a->models[j],g.p,g.width*width*1.e-9,g.length*100.e-9,2.e-9,3.9,mu,.35))return false;
    }
    for(int j=0;j<NF;j++){
        int w=V7_MODEL(j),d=net[j].d,g=net[j].g,s=V7_SOURCE(j);
        if(w<0||w>=ND||d<0||d>=NC||g<0||g>=NC||s<0||s>=NC)return false;
#ifndef V7_COMPACT_LAYOUT
        if(net[j].p!=geometry[w].p)return false;
#endif
        Link k=a->link[j]=(Link){slot(a,d,g),slot(a,d,s),slot(a,g,s),true,s};
        if(k.dg<0||k.ds<0||k.gs<0)return false;
        if(d<NN)a->load[d]+=cap*geometry[w].width;
        if(s<NN)a->load[s]+=cap*geometry[w].width;
    }
    for(int i=0;i<NR;i++){
        Branch b=branches[i];
        if(b.i<0||b.i>=NC||b.j<0||b.j>=NC||b.k<0||b.k!=slot(a,b.i,b.j))return false;
    }
    for(int i=0;i<NC;i++)a->v[i]=V7_INITIAL(i);
    return true;
}

static bool update(Circuit *a,int j,double h){
    int d=net[j].d,g=net[j].g,s=a->link[j].s;
    if(!(a->changed[d]|a->changed[g]|a->changed[s]))return true;
    const IdealMos *m=&a->models[V7_MODEL(j)];
    IdealPins in={a->v[g],a->v[d],a->v[s],0.};
    IdealPoint t;
    if(!ideal_eval(m,in,&t))return false;
    if(t.overdrive<=0.){a->link[j].off=true;return true;}
    IdealMatrix c;
    if(!ideal_charge_gradient(m,in,&c))return false;
    a->link[j].off=false;
    double dd=t.dId.d*1e3,dg=t.dId.g*1e3,ds=t.dId.s*1e3;
    a->stamp[j]=(Bias){t.dc.d*1e3,t.q.d*1e15,t.q.g*1e15,t.q.s*1e15,t.heat*1e3,
        dd+h*(c.d.d*1e15),dg+h*(c.d.g*1e15),ds+h*(c.d.s*1e15),
        h*(c.g.d*1e15),h*(c.g.g*1e15),h*(c.g.s*1e15),
        h*(c.s.d*1e15)-dd,h*(c.s.g*1e15)-dg,h*(c.s.s*1e15)-ds};
    return true;
}

static inline void cross(Circuit *a,int i,int j,int k,double ij,double ji){
    if(i==j){if(i<NN)a->d[i]+=ij+ji;return;}
    if(k>=0&&k<NZ){a->u[k]+=i<j?ij:ji;a->l[k]+=i<j?ji:ij;}
}

static bool stamp_id4(Circuit *a,double h){
    memset(a->q,0,sizeof a->q);
    memset(a->u,0,sizeof a->u);
    memset(a->l,0,sizeof a->l);
    for(int i=0;i<NC;i++){
        a->d[i]=a->load[i]*h;
        a->changed[i]=a->slope!=h||a->last[i]!=a->v[i];
        a->last[i]=a->v[i];
    }
    double heat=0.;
    int failed=0;
#ifdef _OPENMP
#pragma omp parallel for schedule(static) reduction(|:failed) num_threads(4)
#endif
    for(int j=0;j<NF;j++)failed|=!update(a,j,h);
    memset(a->dc,0,sizeof a->dc);
    a->slope=failed?NAN:h;
    if(failed)return false;
    for(int j=0;j<NF;j++){
        if(a->link[j].off)continue;
        const Bias *b=a->stamp+j;
        int d=net[j].d,g=net[j].g,s=a->link[j].s;
        a->dc[d]+=b->id;a->dc[s]-=b->id;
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
        a->dc[x]+=i;a->dc[y]-=i;
        a->q[x]+=q;a->q[y]-=q;
        heat+=i*v;
        a->d[x]+=t;a->d[y]+=t;
        cross(a,x,y,b->k,-t,-t);
    }
    a->heat=heat;
    for(int i=0;i<NN;i++){
        double u=a->load[i]*a->v[i];
        a->q[i]+=u;a->q[GND]-=u;
    }
    return isfinite(heat);
}

static bool assemble_id4(Circuit *a,double h){
    if(!a->fresh||memcmp(&a->slope,&h,sizeof h)||memcmp(a->last,a->v,sizeof a->v)){
        a->fresh=stamp_id4(a,h);
        if(!a->fresh)return false;
    }
    double peak=0.,sum=0.;
    for(int i=0;i<NC;i++){
        a->r[i]=a->dc[i]+(a->q[i]-a->q0[i])*h;
        if(!isfinite(a->r[i])||!isfinite(a->q[i]))return false;
        if(i<NN&&fabs(a->r[i])>peak){peak=fabs(a->r[i]);a->worst=i;}
        sum+=a->q[i];
    }
    a->kcl=peak;
    a->gauss=fabs(sum);
    return true;
}

static bool eliminate(Circuit *a){
    a->fresh=false;
    V7_INDEX(a);
    double *d=a->d,*u=a->u,*l=a->l,*x=a->dx;
    for(int i=0;i<NN;i++)x[i]=-a->r[i];
    for(int i=0;i<NN;i++){
        if(!isfinite(d[i])||fabs(d[i])<1e-18)return false;
        double z=d[i]=1./d[i];
        for(int j=head[i],end=head[i+1];j<end;j++){
            double v=l[j]*z,w=u[j]*z;
            if(!v&&!w)continue;
            int k=col[j];
            d[k]-=v*u[j];
            x[k]-=v*x[i];
            int p=j+1;
#ifdef V7_WALK
            for(uint32_t m=a->mask[a->first[end-j-1]+a->path[j]];m;m&=m-1){
                int t=head[k]+__builtin_ctzl(m);
#else
            for(int t=head[k];p<end;t++){
                if(t==head[k+1])return false;
                if(col[t]!=col[p])continue;
#endif
                u[t]-=v*u[p];
                l[t]-=w*l[p++];
            }
        }
    }
    a->norm=.3;
    for(int i=NN-1;i>=0;i--){
        double v=x[i];
        for(int j=head[i];j<head[i+1];j++)v-=u[j]*x[col[j]];
        x[i]=v*d[i];
        if(!isfinite(x[i]))return false;
        if(fabs(x[i])>a->norm)a->norm=fabs(x[i]);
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
        double scale=.3/a->norm;
        for(int i=0;i<NN;i++)a->v[i]+=a->dx[i]*scale;
    }
    return false;
}
#endif
