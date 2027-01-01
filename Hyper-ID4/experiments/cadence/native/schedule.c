#include "schedule.h"
#include <stdbool.h>

typedef int64_t Tick;
typedef struct {
    Tick rate,next,shipped,blocked;
    unsigned q,cap,depth;
    int summary,fee,enabled;
} Lane;

int initialize(Cost *c,const uint8_t *bytes,size_t n){
    if(!c||!bytes||n!=IMAGE)return 0;
    c->signal=bytes[0];
    c->dispatch=bytes[1];
    c->selected=bytes[2];
    c->admit=bytes[3];
    c->edge=bytes[4];
    c->adjust=bytes[5];
    c->flux=bytes[6];
    for(int i=0;i<16;i++){
        c->prefix[i][0]=0;
        for(int j=0;j<16;j++){
            c->value[i][j]=bytes[7+i*16+j];
            c->prefix[i][j+1]=c->prefix[i][j]+c->value[i][j];
        }
    }
    return 1;
}
static inline bool in(double x,double low,double high){
    return x>=low&&x<=high&&(double)(Tick)x==x;
}
static inline int potential(unsigned q){
    return (int)((q>>4)+(q>>8)+(q>>12));
}
static inline int summary(const Cost *c,unsigned cap,unsigned q){
    int value=c->value[cap&15][q&15];
    if(cap>15)value+=c->value[(cap>>4)&15][(q>>4)&15];
    if(cap>255)value+=c->value[(cap>>8)&15][(q>>8)&15];
    if(cap>4095)value+=c->value[cap>>12][q>>12];
    return value;
}
static int integral(const Cost *c,unsigned cap,unsigned q){
    int value=0;
    for(unsigned size=1;cap;size*=16,cap>>=4){
        unsigned high=q/size;
        value+=(int)((high>>4)*size)*c->prefix[cap&15][16];
        value+=(int)size*c->prefix[cap&15][high&15];
        value+=(int)(q%size)*c->value[cap&15][high&15];
    }
    return value;
}
static inline unsigned first(unsigned mask){
    return (unsigned)__builtin_ctz(mask);
}
static inline unsigned choose(unsigned mask,unsigned turn){
    unsigned high=mask>>turn;
    return high?turn+first(high):first(mask);
}
static inline Tick lower(Tick a,Tick b){return a<b?a:b;}
static void watch(const Lane *l,unsigned i,bool take,Tick dock,int event,Tick *stop,unsigned *hits){
    if(!l->enabled||l->next>*stop)return;
    Tick gap=(Tick)l->cap-l->q+take;
    if(event==2&&(!gap||(take&&l->next==dock&&gap==1)))return;
    Tick candidate=l->next+(gap-(event==2))*l->rate;
    if(candidate>*stop)return;
    if(candidate<*stop)*hits=0;
    *stop=candidate;
    *hits|=1u<<i;
}
int schedule(const Cost *c,double *io,size_t size){
    if(!io||!c||size!=WORDS||!in(io[0],1,LANES)||!in(io[1],1,1000000000)||
       !in(io[2],1,io[1])||!in(io[3],0,UINT64_C(1)<<36)||!in(io[4],0,io[0]-1)||
       !in(io[5],0,15)||!in(io[6],0,1)||!in(io[7],0,3)||!in(io[8],0,2000000))return -1;
    const unsigned n=(unsigned)io[0],event=(unsigned)io[7];
    const bool packing=io[6]!=0;
    const Tick period=(Tick)io[1],until=(Tick)io[3];
    Tick dock=(Tick)io[2],signal=(Tick)io[5],calls=0,clocks=0,visits=0,arrivals=0,idle=0;
    unsigned turn=(unsigned)io[4],active=0,hits=0;
    int blocks=0,budget=(int)io[8],serviceCalls=1+(int)n,serviceCost=c->signal+(int)n*c->dispatch;
    Lane lanes[LANES];
    for(unsigned i=0;i<n;i++){
        const double *v=io+HEADER+STRIDE*i;
        if(!in(v[0],1,1000000000)||!in(v[1],1,v[0])||!in(v[2],1,65535)||
           !in(v[3],0,v[2])||!in(v[4],0,1))return -1;
        Lane *l=lanes+i;
        l->rate=(Tick)v[0];l->next=(Tick)v[1];l->cap=(unsigned)v[2];
        l->q=(unsigned)v[3];l->enabled=(int)v[4];l->shipped=l->blocked=0;
        l->depth=1+(l->cap>15)+(l->cap>255)+(l->cap>4095);
        l->summary=summary(c,l->cap,l->q);
        l->fee=c->signal+c->admit+c->edge+c->adjust*(int)l->depth;
        serviceCalls+=(int)l->depth;
        serviceCost+=l->summary;
        clocks+=(Tick)c->flux*potential(l->q);
        if(l->q)active|=1u<<i;
    }
    Tick pos=0;
    while(pos<until){
        if(++blocks>budget)return 0;
        if((!active||!packing)&&pos+1==dock){
            Tick limit=until;
            for(unsigned i=0;i<n;i++)limit=lower(limit,lanes[i].next-1);
            if(limit>=dock+period){
                Tick count=1+(limit-dock)/period;
                signal+=8*count;
                calls+=count*serviceCalls;
                clocks+=count*serviceCost;
                visits+=count;
                if(packing)idle+=count;
                dock+=count*period;
                pos=limit;
                continue;
            }
        }
        bool serve=pos+1==dock;
        unsigned chosen=n;
        Tick stop=lower(until,dock-1);
        if(serve){
            signal+=8;
            calls+=serviceCalls;
            clocks+=serviceCost;
            visits++;
            stop=lower(until,dock+period-1);
            if(packing&&active){
                chosen=choose(active,turn);
                lanes[chosen].shipped++;
                turn=chosen+1==n?0:chosen+1;
                clocks+=c->selected;
                if(event==1){
                    hits=1u<<chosen;
                    stop=dock;
                }
            }else if(packing)idle++;
        }
        if(event>=2)for(unsigned i=0;i<n;i++)watch(lanes+i,i,i==chosen,dock,(int)event,&stop,&hits);
        for(unsigned i=0;i<n;i++){
            Lane *l=lanes+i;
            const bool take=i==chosen;
            if(!take&&l->next>stop)continue;
            const bool tie=serve&&l->next==dock;
            unsigned q=l->q-take;
            if(take&&!tie){
                calls+=l->depth;
                clocks+=c->adjust*(int)l->depth;
            }
            int old=l->summary,after=old;
            if(l->next<=stop){
                Tick k=1;
                if(l->next+l->rate<=stop)k+=(stop-l->next)/l->rate;
                l->next+=k*l->rate;
                arrivals+=k;
                signal+=k*(2*i+1);
                calls+=k*(3+3*l->depth)-(tie?l->depth:0);
                clocks+=k*l->fee;
                const unsigned pushed=l->enabled?(unsigned)lower(k,l->cap-q):0;
                if(l->enabled)l->blocked+=k-pushed;
                const unsigned last=q+pushed;
                after=last==l->q?old:summary(c,l->cap,last);
                if(k==1)clocks+=after+(tie?0:take?summary(c,l->cap,q):old);
                else{
                    int before=take?summary(c,l->cap,q):old;
                    int area=integral(c,l->cap,last)-integral(c,l->cap,q);
                    clocks+=2*(Tick)area+after-before+2*(k-pushed)*after-(tie?before:0);
                }
                q=last;
            }else after=summary(c,l->cap,q);
            serviceCost+=after-old;
            l->summary=after;l->q=q;
            active=(active&~(1u<<i))|((unsigned)(q!=0)<<i);
        }
        pos=stop;
        if(hits)break;
        if(serve)dock+=period;
    }
    for(unsigned i=0;i<n;i++){
        double *v=io+HEADER+STRIDE*i;
        Lane *l=lanes+i;
        clocks-=(Tick)c->flux*potential(l->q);
        v[3]=l->q;v[5]=(double)l->shipped;v[6]=(double)l->blocked;
    }
    io[4]=turn;io[5]=(double)(signal&15);io[9]=(double)pos;io[10]=hits;
    io[11]=(double)calls;io[12]=(double)clocks;io[13]=blocks;
    io[14]=(double)visits;io[15]=(double)arrivals;io[8]=(double)idle;
    return 1;
}
