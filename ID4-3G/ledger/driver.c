#include <inttypes.h>
#include "../src/nodal.h"
#include "../cpu_bus.h"

static Circuit a;
static unsigned ramp[NC];
static double begin[NC],target[NC],previous[NC];

static void trace_header(void){
    fputs("step,time_s,vdd_A,heat_W,kcl_A,gauss_C",stdout);
    for(int i=0;i<NC;i++)printf(",%s_V,%s_C,%s_A",labels[i],labels[i],labels[i]);
    putchar('\n');
}

static void trace_row(uint64_t step){
    printf("%" PRIu64 ",%.17g,%.17g,%.17g,%.17g,%.17g",step,step/3.e12,a.r[VDD]*.001,a.heat*.001,a.kcl*.001,a.gauss*1.e-15);
    for(int i=0;i<NC;i++)printf(",%.17g,%.17g,%.17g",a.v[i],a.q[i]*1.e-15,a.r[i]*.001);
    putchar('\n');
}

int main(int argc,char **argv){
    bool trace=false,matched=true,quiet=false;
    for(int i=1;i<argc;i++){
        if(!strcmp(argv[i],"--trace"))trace=true;
        else if(!strcmp(argv[i],"--nominal"))matched=false;
        else if(!strcmp(argv[i],"--matched"))matched=true;
        else if(!strcmp(argv[i],"--summary-only"))quiet=true;
        else return 64;
    }
    if(trace&&quiet)return 64;
    if(!setup(&a,.1,matched)||!assemble_id4(&a,0.))return 1;
    if(trace)trace_header();
    memcpy(begin,a.v,sizeof begin);
    memcpy(target,a.v,sizeof target);
    memcpy(a.q0,a.q,sizeof a.q);
    uint64_t total=0,ticks=0;
    double heat=0.,supply=0.,external=0.,work=0.,balance=0.,peak_error=0.;
    int status;
    char token[32];
    while((status=scanf("%31s",token))==1){
        if(!cycles_arg(token,&ticks)||ticks>UINT64_MAX-total)return 2;
        for(int i=VDD+1;i<NC;i++){
            double x;
            if(scanf("%lf",&x)!=1||!isfinite(x))return 3;
            if(x!=target[i]){
                begin[i]=a.v[i];
                target[i]=x;
                ramp[i]=0;
            }
        }
        for(uint64_t step=0;step<ticks;step++){
            for(int i=VDD+1;i<NC;i++){
                if(ramp[i]<25)ramp[i]++;
                a.v[i]=ramp[i]==25?target[i]:begin[i]+(target[i]-begin[i])*(ramp[i]/25.);
            }
            total++;
            if(CLOCK_PIN)a.v[CLOCK_PIN]=locked_core(phase_at(total));
            memcpy(previous,a.q0,sizeof previous);
            if(!id4_solve(&a,3.)){
                fprintf(stderr,"tick=%" PRIu64 " node=%s v=%.17g residual=%.17g",total,labels[a.worst],a.v[a.worst],a.kcl);
                return 4;
            }
            for(int i=0;i<NX;i++)if(a.v[exclusive[2*i]]>.5&&a.v[exclusive[2*i+1]]>.5){
                fprintf(stderr,"overlap=%d tick=%" PRIu64,i,total);
                return 5;
            }
            double input=0.,dq=0.;
            for(int i=VDD+1;i<NC;i++)input+=a.v[i]*a.r[i];
            for(int i=0;i<NC;i++)dq+=a.v[i]*(a.q[i]-previous[i]);
            double error=(input+a.r[VDD]-a.heat)/3.-dq;
            balance+=error;
            peak_error=fmax(peak_error,fabs(error));
            external+=input/3.;
            work+=dq;
            if(trace)trace_row(total);
            heat+=a.heat/3.;
            supply+=a.r[VDD]/3.;
        }
        if(!trace&&!quiet){
            for(int i=0;i<NP;i++)printf("%.17g ",a.v[probe[i]]);
            putchar('\n');
        }
    }
    if(!total||fflush(stdout)||ferror(stdout)||status!=EOF||ferror(stdin)||!isfinite(heat)||!isfinite(supply)||a.updates!=total)return 6;
    if(!isfinite(balance)||!isfinite(work)||!isfinite(external)||a.peak>5.e-10||a.peak_q>1.e-9||heat<0.)return 7;
    fprintf(stderr,"{\"ticks\":%" PRIu64 ",\"iterations\":%" PRIu64 ",\"kcl_A\":%.17g,\"gauss_C\":%.17g,"
        "\"heat_fJ\":%.17g,\"supply_fJ\":%.17g,\"inputs_fJ\":%.17g,\"charge_work_fJ\":%.17g,"
        "\"balance_fJ\":%.17g,\"peak_error_fJ\":%.17g}\n",
        total,a.solves,a.peak*.001,a.peak_q*1e-15,heat,supply,external,work,balance,peak_error);
    return 0;
}
