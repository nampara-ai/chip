#include "../src/nodal.h"
#include "../cpu_bus.h"
#include <inttypes.h>

static Circuit a;

static void pins(IdealPins x){
    printf(" %a %a %a %a",x.g,x.d,x.s,x.b);
}

static int physical(void){
    int p,w,matched,status;
    IdealPins v;
    double x;
    IdealPoint prev={0};
    bool first=true;
    while((status=scanf("%d%d%d%la%la%la%la%la",&p,&w,&matched,&v.g,&v.d,&v.s,&v.b,&x))==8){
        IdealMos m;
        IdealPoint z;
        IdealMatrix c={0};
        IdealTransient t;
        IdealChannel u;
        double width=matched?750.:(p<0?1000.:500.);
        double mu=matched?.03:(p<0?.0225:.045);
        if(!ideal_mos(&m,p,w*width*1e-9,100.e-9,2.e-9,3.9,mu,.35)||
            !ideal_eval(&m,v,&z)||!ideal_channel(&m,v,x,&u)||
            !ideal_transient(&z,first?NULL:&prev,1./3.e12,&t))return 1;
        bool grad=ideal_charge_gradient(&m,v,&c);
        printf("%d %d %d",z.region,z.swapped,grad);
        printf(" %a %a %a %a %a %a %a %a",m.w,m.l,m.tox,m.mu,m.vt,m.cox,m.cg,m.k);
        printf(" %a %a %a %a %a",z.overdrive,z.eta,z.gm,z.gds,z.heat);
        pins(z.dc);pins(z.q);pins(z.dId);
        pins(c.g);pins(c.d);pins(c.s);pins(c.b);
        pins(t.displacement);pins(t.total);
        printf(" %a %a %a %a %a\n",u.voltage,u.inversion,u.field,u.speed,u.oxide_gradient);
        first=false;
        prev=z;
    }
    return status!=EOF||ferror(stdin)||ferror(stdout);
}

static int timing(void){
    LockedPlan plan;
    LockedVoltages v;
    Rom rom={.from=0x5a,.to=0xa5};
    if(!locked_plan(&plan,1,7,LOCKED_LINEAR,5.,5.,1.,"10011","11010"))return 1;
    uint64_t step;
    int status;
    while((status=scanf("%" SCNu64,&step))==1){
        CpuBusSample b=drive_bus(&rom,step);
        if(!locked_read(&plan,step/1000,(uint32_t)(step%1000),(uint32_t)(step%7),&v))return 2;
        printf("%" PRIu64 " %a %a %a",step,b.time_s,b.clock,b.reset);
        for(int i=0;i<8;i++)printf(" %a",b.instr[i]);
        printf(" %a %a %a %a %a",v.vdd,v.vss,v.vm,v.core,v.route);
        printf(" %a %a %a %a",v.strobe6,v.strobe45,v.ddr12,v.ddr9);
        printf(" %a %a %a %a %a\n",v.nyquist,v.txp,v.txn,v.rxp,v.rxn);
    }
    return status!=EOF||ferror(stdin)||ferror(stdout);
}

static int nodal(bool matched){
    if(!setup(&a,.1,matched))return 1;
    for(int i=0;i<NC;i++)if(scanf("%la",a.v+i)!=1)return 2;
    if(!assemble_id4(&a,0.))return 3;
    memcpy(a.q0,a.q,sizeof a.q0);
    for(int i=0;i<NC;i++)if(scanf("%la",a.v+i)!=1)return 4;
    if(!assemble_id4(&a,3.))return 5;
    for(int i=0;i<NC;i++)printf("%a %a %a %a %a\n",a.load[i],a.q0[i],a.q[i],a.r[i],a.d[i]);
    V7_INDEX(&a);
    for(int i=0;i<NN;i++)for(int j=head[i];j<head[i+1];j++)
        printf("%d %d %a %a\n",i,col[j],a.u[j],a.l[j]);
    printf("%a %a\n",a.heat,a.kcl);
    if(!eliminate(&a))return 6;
    for(int i=0;i<NN;i++)printf("%a\n",a.dx[i]);
    return ferror(stdout);
}

int main(int argc,char **argv){
    if(argc!=2)return 64;
    if(!strcmp(argv[1],"physical"))return physical();
    if(!strcmp(argv[1],"timing"))return timing();
    if(!strcmp(argv[1],"labels")){
        printf("%d %d %d %d\n",NC,NN,NF,NZ);
        for(int i=0;i<NC;i++)puts(labels[i]);
        return ferror(stdout);
    }
    if(!strcmp(argv[1],"devices")){
        if(!setup(&a,.1,1))return 1;
        for(int i=0;i<NF;i++){
            Geometry g=geometry[V7_MODEL(i)];
            printf("%d %a %a %d %d %d\n",g.p,g.width,g.length,net[i].d,net[i].g,(int)a.link[i].s);
        }
        return ferror(stdout);
    }
    if(!strcmp(argv[1],"matched"))return nodal(true);
    if(!strcmp(argv[1],"nominal"))return nodal(false);
    if(!strcmp(argv[1],"initial"))return !(setup(&a,.1,1)&&id4_solve(&a,0.));
    return 64;
}
