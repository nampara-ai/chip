#ifndef CHIP_IDEAL_H
#define CHIP_IDEAL_H
#include <float.h>
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>

typedef struct {double g,d,s,b;} IdealPins;
typedef struct {IdealPins g,d,s,b;} IdealMatrix;
typedef struct {int p;double w,l,tox,eps,mu,vt,cox,cg,k;} IdealMos;
enum IdealRegion {IDEAL_CUTOFF=0,IDEAL_TRIODE,IDEAL_SATURATION};
typedef struct {
    enum IdealRegion region;
    bool swapped;
    double overdrive,eta,gm,gds,heat;
    IdealPins dc,q,dId;
} IdealPoint;
typedef struct {double x,y,voltage,inversion,field,speed,oxide_gradient;} IdealChannel;
typedef struct {IdealPins displacement,total;double kcl,gauss;} IdealTransient;
enum IdealMode {IDEAL_RZ,IDEAL_NRZ,IDEAL_CLOCK};
enum IdealShape {IDEAL_LINEAR,IDEAL_COSINE};
typedef struct {
    IdealMos m;
    IdealPins rails;
    double low,high,hz,dt,duty,rise,fall,down;
    uint32_t steps;
    enum IdealMode mode;
    enum IdealShape shape;
} IdealDrive;
typedef struct {IdealPins pins;IdealPoint point;} IdealBias;

static inline bool ideal_positive(double x){return x>0.&&isfinite(x);}
static inline bool ideal_pins_finite(IdealPins v){
    return isfinite(v.g)&&isfinite(v.d)&&isfinite(v.s)&&isfinite(v.b);
}

static inline bool ideal_mos(IdealMos *out,int p,double w,double l,double tox,double eps,double mu,double vt){
    if(!out||(p!=1&&p!=-1)||!ideal_positive(w)||!ideal_positive(l)||!ideal_positive(tox)||
       !ideal_positive(eps)||!ideal_positive(mu)||vt<0.||!isfinite(vt))return false;
    double cox=8.8541878128e-12*eps/tox,cg=cox*w*l,k=mu*cox*(w/l);
    if(!ideal_positive(cox)||!ideal_positive(cg)||!ideal_positive(k))return false;
    *out=(IdealMos){p,w,l,tox,eps,mu,vt,cox,cg,k};
    return true;
}

static inline void ideal_partition(const IdealMos *m,double e,double *d,double *s){
    double f=(2./15.)*m->cg/((1.+e)*(1.+e));
    *d=f*(((3.*e+6.)*e+4.)*e+2.);
    *s=f*(((2.*e+4.)*e+6.)*e+3.);
}

static inline bool ideal_eval(const IdealMos *m,IdealPins v,IdealPoint *out){
    if(!m||!out||!ideal_pins_finite(v))return false;
    double p=m->p,ds=p*(v.d-v.s);
    bool rev=ds<0.;
    double a=p*(v.g-(rev?v.d:v.s))-m->vt,x=fabs(ds);
    if(!isfinite(a)||!isfinite(x))return false;
    IdealPoint t={.region=IDEAL_CUTOFF,.swapped=rev,.overdrive=a,.eta=1.};
    if(a>0.){
        double id;
        if(x<a){
            t.region=IDEAL_TRIODE;
            t.gm=m->k*x;
            t.gds=m->k*(a-x);
            id=m->k*x*(a-.5*x);
            t.eta=1.-x/a;
        }else{
            t.region=IDEAL_SATURATION;
            t.gm=m->k*a;
            id=.5*m->k*a*a;
            t.eta=0.;
        }
        id*=rev?-p:p;
        t.dc=(IdealPins){0.,id,-id,0.};
        t.heat=id*(v.d-v.s);
        double d,s;
        ideal_partition(m,t.eta,&d,&s);
        t.q.d=-p*a*(rev?s:d);
        t.q.s=-p*a*(rev?d:s);
        t.q.g=-(t.q.d+t.q.s);
        double gm=t.gm,gd=t.gds;
        t.dId=rev?(IdealPins){-gm,gm+gd,-gd,0.}:(IdealPins){gm,gd,-gm-gd,0.};
        if(!isfinite(t.heat)||!ideal_pins_finite(t.q)||!ideal_pins_finite(t.dId))return false;
    }
    *out=t;
    return true;
}

static inline bool ideal_charge_gradient(const IdealMos *m,IdealPins v,IdealMatrix *out){
    if(!m||!out||!ideal_pins_finite(v))return false;
    double p=m->p,a=p*(v.g-v.s)-m->vt,b=p*(v.g-v.d)-m->vt;
    if(!isfinite(a)||!isfinite(b))return false;
    if(a<=0.&&b<=0.){
        *out=(IdealMatrix){0};
        return a<0.&&b<0.;
    }
    bool rev=a<b;
    double e=rev?(a>0.?a/b:0.):(b>0.?b/a:0.);
    double t=1.+e,f=(2./15.)*m->cg/(t*t*t);
    double dd=f*e*((3.*e+9.)*e+8.);
    double ds=f*((2.*e+6.)*e+2.);
    double sd=f*e*((2.*e+6.)*e+2.);
    double ss=f*((8.*e+9.)*e+3.);
    IdealPins d={-dd-ds,dd,ds,0.},s={-sd-ss,sd,ss,0.};
    if(rev){
        d=(IdealPins){-sd-ss,ss,sd,0.};
        s=(IdealPins){-dd-ds,ds,dd,0.};
    }
    IdealPins g={-d.g-s.g,-d.d-s.d,-d.s-s.s,0.};
    *out=(IdealMatrix){g,d,s,{0.,0.,0.,0.}};
    return ideal_pins_finite(g)&&ideal_pins_finite(d)&&ideal_pins_finite(s);
}

static inline bool ideal_channel(const IdealMos *m,IdealPins v,double x,IdealChannel *out){
    IdealPoint z;
    if(!out||!(x>=0.&&x<=1.)||!ideal_eval(m,v,&z))return false;
    double src=z.swapped?v.d:v.s;
    IdealChannel c={.x=x,.y=m->l*x,.voltage=src};
    if(z.overdrive>0.){
        double root=sqrt(1.-x+x*z.eta*z.eta);
        double a=z.overdrive;
        c.voltage+=m->p*a*(1.-root);
        c.inversion=-m->p*m->cox*a*root;
        c.field=root>0.?-m->p*a*(1.-z.eta*z.eta)/(2.*m->l*root):-m->p*INFINITY;
        c.speed=m->mu*fabs(c.field);
    }
    c.oxide_gradient=(v.g-c.voltage)/m->tox;
    *out=c;
    return true;
}

static inline bool ideal_transient(const IdealPoint *z,const IdealPoint *prev,double dt,IdealTransient *out){
    if(!z||!out||!ideal_positive(dt))return false;
    IdealPins q=z->q,r=prev?prev->q:q;
    IdealPins d={(q.g-r.g)/dt,(q.d-r.d)/dt,(q.s-r.s)/dt,(q.b-r.b)/dt};
    IdealPins t={z->dc.g+d.g,z->dc.d+d.d,z->dc.s+d.s,z->dc.b+d.b};
    if(!ideal_pins_finite(t))return false;
    *out=(IdealTransient){d,t,fabs(t.g+t.d+t.s+t.b),fabs(q.g+q.d+q.s+q.b)};
    return true;
}

static inline bool ideal_drive(IdealDrive *out,const IdealMos *m,IdealPins rails,double low,double high,
        double hz,uint32_t steps,double duty,double rise,double fall,enum IdealMode mode,enum IdealShape shape){
    if(!out||!m||!ideal_pins_finite(rails)||!isfinite(low)||!isfinite(high)||low>=high||
       !ideal_positive(hz)||!steps||!(duty>0.&&duty<1.)||!ideal_positive(rise)||!ideal_positive(fall)||
       (mode!=IDEAL_RZ&&mode!=IDEAL_NRZ&&mode!=IDEAL_CLOCK)||(shape!=IDEAL_LINEAR&&shape!=IDEAL_COSINE))return false;
    double frac=shape==IDEAL_LINEAR?.6:asin(.6)/acos(0.);
    double up=rise*hz/frac,dn=fall*hz/frac,down=duty+.5*(up-dn);
    if(!ideal_positive(up)||!ideal_positive(dn)||!ideal_positive(1./(hz*steps))||
       (mode==IDEAL_NRZ?up>1.||dn>1.:up>down||down+dn>1.))return false;
    *out=(IdealDrive){*m,rails,low,high,hz,1./(hz*steps),duty,up,dn,down,steps,mode,shape};
    return true;
}

static inline double ideal_edge(double phase,enum IdealShape shape){
    if(phase<=0.)return 0.;
    if(phase>=1.)return 1.;
    return shape==IDEAL_LINEAR?phase:.5*(1.-cos(acos(-1.)*phase));
}

static inline size_t ideal_cases(const IdealDrive *d){
    return d->mode==IDEAL_CLOCK?1:d->mode==IDEAL_RZ?2:4;
}

static inline double ideal_level(const IdealDrive *d,size_t pair,double t){
    double u;
    if(d->mode==IDEAL_NRZ){
        u=pair==0?0.:pair==3?1.:pair==1?ideal_edge(t/d->rise,d->shape):1.-ideal_edge(t/d->fall,d->shape);
    }else if(d->mode==IDEAL_RZ&&!pair)u=0.;
    else u=t<d->down?ideal_edge(t/d->rise,d->shape):1.-ideal_edge((t-d->down)/d->fall,d->shape);
    return d->low+(d->high-d->low)*u;
}

static inline bool ideal_bias(const IdealDrive *d,size_t pair,uint32_t phase,IdealBias *out){
    if(!d||!out||phase>=d->steps||pair>=ideal_cases(d))return false;
    out->pins=d->rails;
    out->pins.g=ideal_level(d,pair,(double)phase/d->steps);
    return ideal_eval(&d->m,out->pins,&out->point);
}

static inline size_t ideal_bias_count(const IdealDrive *d){
    if(!d||!d->steps||SIZE_MAX/d->steps<ideal_cases(d))return 0;
    return ideal_cases(d)*d->steps;
}

static inline bool ideal_compile(const IdealDrive *d,IdealBias *table,size_t count){
    if(!d||!table||!count||ideal_bias_count(d)!=count)return false;
    for(size_t i=0;i<count;i++)if(!ideal_bias(d,i/d->steps,(uint32_t)(i%d->steps),table+i))return false;
    return true;
}

static inline bool ideal_at(const IdealDrive *d,const IdealBias *table,size_t count,const char *bits,
        size_t n,uint64_t step,const IdealBias **out){
    if(!d||!table||!out||!d->steps||!count||count!=ideal_bias_count(d)||(!bits&&n))return false;
    uint64_t k=step/d->steps;
    size_t pair=0;
    if(d->mode!=IDEAL_CLOCK){
        if((k<n&&bits[k]!='1'&&bits[k]!='0')||(k>0&&k-1<n&&bits[k-1]!='1'&&bits[k-1]!='0'))return false;
        pair=(k<n&&bits[k]=='1');
        if(d->mode==IDEAL_NRZ&&k>0&&k-1<n&&bits[k-1]=='1')pair+=2;
    }
    *out=table+pair*d->steps+step%d->steps;
    return true;
}

static inline bool ideal_sample(const IdealDrive *d,const IdealBias *table,size_t count,const char *bits,
        size_t n,uint64_t step,const IdealBias **out,IdealTransient *t){
    const IdealBias *prev=NULL;
    if(!ideal_at(d,table,count,bits,n,step,out))return false;
    if(step&&!ideal_at(d,table,count,bits,n,step-1,&prev))return false;
    return ideal_transient(&(*out)->point,prev?&prev->point:NULL,d->dt,t);
}
#endif
