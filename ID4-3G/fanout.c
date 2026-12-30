#include "device/ideal.h"
#include <stdio.h>

typedef struct {IdealMos n,p;double scale;int fanout;} Chain;
typedef struct {double qd,qg,i,d,g,dd,dg,gd,gg;} Stamp;
typedef struct {double a,b,qa,qb;} State;
typedef struct {double t[3],kcl;} Edge;

static bool stamp(const Chain *c,double in,double out,Stamp *z){
    *z=(Stamp){0};
    for(int p=0;p<=1;p++){
        const IdealMos *m=p?&c->p:&c->n;
        IdealPins v={in,out,p,p};
        IdealPoint x;
        IdealMatrix j={0};
        if(!ideal_eval(m,v,&x))return false;
        if(!ideal_charge_gradient(m,v,&j)&&x.overdrive!=0.)return false;
        z->i+=x.dc.d;z->g+=x.dId.g;z->d+=x.dId.d;
        z->qd+=x.q.d;z->qg+=x.q.g;
        z->dd+=j.d.d;z->dg+=j.d.g;z->gd+=j.g.d;z->gg+=j.g.g;
    }
    return true;
}

static bool step(const Chain *c,double in,double dt,State *s,Edge *e){
    double a=s->a,b=s->b,n=c->fanout,cap=.2e-15*c->scale;
    for(int k=0;k<40;k++){
        Stamp x,y;
        if(!stamp(c,in,a,&x)||!stamp(c,a,b,&y))return false;
        double qa=x.qd+n*y.qg,qb=y.qd;
        if(!dt){
            *s=(State){a,b,qa,qb};
            return true;
        }
        double f=x.i+((qa-s->qa)+cap*(a-s->a))/dt;
        double h=y.i+((qb-s->qb)+cap*(b-s->b))/dt;
        double norm=fmax(fabs(f),fabs(h));
        if(!isfinite(norm))return false;
        if(norm<=5.e-14){
            e->kcl=fmax(norm,e->kcl);
            *s=(State){a,b,qa,qb};
            return true;
        }
        double u=x.d+(cap+x.dd+n*y.gg)/dt,v=n*y.gd/dt;
        double w=y.g+y.dg/dt,z=y.d+(cap+y.dd)/dt,det=u*z-v*w;
        if(det==0.||!isfinite(det))return false;
        double da=(v*h-z*f)/det,db=(w*f-u*h)/det;
        double alpha=.1/fmax(.1,fmax(fabs(da),fabs(db)));
        a+=da*alpha;
        b+=db*alpha;
    }
    return false;
}

static bool edge(const Chain *c,double slew,double dt,bool rise,Edge *e){
    State s={rise?0.:1.,rise?1.:0.,0.,0.};
    *e=(Edge){0};
    if(!step(c,s.b,0.,&s,e))return false;
    double ramp=slew/.6;
    int crossing=0;
    for(int k=1;k*dt<=ramp+50.e-12*c->scale;k++){
        double t=k*dt,y=fmin(1.,t/ramp);
        double prev=rise?s.a:1.-s.a;
        if(!step(c,rise?1.-y:y,dt,&s,e))return false;
        double value=rise?s.a:1.-s.a;
        while(crossing<3){
            double mark=.2+.3*crossing;
            if(value<mark)break;
            if(!(prev<mark&&value>prev))return false;
            e->t[crossing++]=((k-1)+(mark-prev)/(value-prev))*dt;
        }
        if(crossing==3)return true;
    }
    return false;
}

static bool run(int l,int fanout,bool matched,int refinement,bool fixed){
    double r=l/100.,scale=r*r,dt=scale/(3.e12*refinement),slew=5.e-12*(fixed?1.:scale);
    Chain c={.scale=scale,.fanout=fanout};
    if(!ideal_mos(&c.n,1,(matched?750.:500.)*r*1.e-9,l*1.e-9,2.e-9,3.9,matched?.03:.045,.35)||
       !ideal_mos(&c.p,-1,(matched?750.:1000.)*r*1.e-9,l*1.e-9,2.e-9,3.9,matched?.03:.0225,.35))return false;
    Edge up,dn;
    if(!edge(&c,slew,dt,true,&up)||!edge(&c,slew,dt,false,&dn))return false;
    printf("{\"length_nm\":%d,\"fanout\":%d,\"matched\":%d,\"refinement\":%d,\"fixed\":%d,"
        "\"dt_ps\":%.17g,\"input_ps\":%.17g,\"rise_ps\":%.17g,\"fall_ps\":%.17g,"
        "\"tPLH_ps\":%.17g,\"tPHL_ps\":%.17g,\"peak_kcl_A\":%.17g}\n",
        l,fanout,matched,refinement,fixed,dt*1.e12,slew*1.e12,(up.t[2]-up.t[0])*1.e12,
        (dn.t[2]-dn.t[0])*1.e12,(up.t[1]-slew/1.2)*1.e12,(dn.t[1]-slew/1.2)*1.e12,
        fmax(up.kcl,dn.kcl));
    return true;
}

int main(void){
    for(int matched=0;matched<=1;matched++)for(int i=0;i<2;i++)for(int f=1;f<=4;f*=2){
        int l=i?12:100;
        for(int r=32;r<=1024;r*=2)if(!run(l,f,matched,r,false))return 1;
        if(l==12&&!run(l,f,matched,64,true))return 2;
    }
    return fflush(stdout)!=0;
}
