#include "wire_proto.h"
#include "device/ideal.h"
#include <inttypes.h>
#include <stdlib.h>

static WireSample samples[4096];
static const char *regions[]={"CUTOFF","TRIODE","SATURATION"};

typedef struct {double x,r;} Sum;

static inline void add(Sum *s,double x){
    double t=s->x+x;
    s->r+=fabs(x)>fabs(s->x)?(x-t)+s->x:(s->x-t)+x;
    s->x=t;
}

static void values(FILE *f,IdealPins v){
    fprintf(f,",%.17g,%.17g,%.17g,%.17g",v.g,v.d,v.s,v.b);
}

static void header(FILE *f){
    fputs("step,time_s,bit_val,region,Vg_V,Vd_V,Vs_V,Vb_V,Ig_dc_A,Id_dc_A,Is_dc_A,Ib_dc_A,"
          "Ig_disp_A,Id_disp_A,Is_disp_A,Ib_disp_A,Ig_tot_A,Id_tot_A,Is_tot_A,Ib_tot_A,"
          "Qg_C,Qd_C,Qs_C,Qb_C,kcl_err_A,gauss_err_C,heat_W\n",f);
}

int main(int argc,char **argv){
    bool inspect=false,summary=false;
    int p=1;
    const char *path=NULL;
    for(int j=1;j<argc;j++){
        const char *key=argv[j];
        if(!strcmp(key,"--inspect"))inspect=true;
        else if(!strcmp(key,"--summary-only"))summary=true;
        else if(!strcmp(key,"--pmos"))p=-1;
        else if(!strcmp(key,"--nmos"))p=1;
        else if(!strcmp(key,"--csv")&&j+1<argc)path=argv[++j];
        else return 64;
    }
    if(summary&&path)return 64;
    IdealMos m;
    if(!ideal_mos(&m,p,p==1?500.e-9:1000.e-9,100.e-9,2.e-9,3.9,p==1?.045:.0225,.35))return 64;
    WireHeader h;
    if(!wire_binary(stdin)||fread(&h,sizeof h,1,stdin)!=1)return 65;
    wire_header_order(&h);
    if(!wire_header_ok(&h))return 65;
    FILE *csv=NULL;
    if(!summary){
        csv=path&&strcmp(path,"-")?fopen(path,"w"):stdout;
        if(!csv)return 73;
        header(csv);
    }
    if(inspect)fputs("step time_ps gate_V region gate_uA drain_uA source_uA kcl_A\n",stderr);
    uint64_t n=h.total_steps+1,regime[3]={0};
    double max_g=0.,min_g=0.,max_d=0.,min_d=0.,kcl=0.,gauss=0.;
    Sum u={0},d={0},g={0},hjoule={0};
    IdealPoint prev={0};
    for(uint64_t base=0;base<n;){
        size_t batch=n-base>=4096?4096:(size_t)(n-base);
        if(fread(samples,sizeof *samples,batch,stdin)!=batch)return 65;
        for(size_t j=0;j<batch;j++){
            WireSample s=samples[j];
            wire_sample_order(&s);
            if(!wire_sample_ok(&h,&s,base+j))return 65;
            IdealPins v={s.v_gate,s.v_drain,s.v_source,s.v_body};
            IdealPoint z;
            IdealTransient t;
            if(!ideal_eval(&m,v,&z)||!ideal_transient(&z,s.step?&prev:NULL,h.dt_s,&t))return 65;
            regime[z.region]++;
            max_g=fmax(max_g,t.total.g);min_g=fmin(min_g,t.total.g);
            max_d=fmax(max_d,t.total.d);min_d=fmin(min_d,t.total.d);
            kcl=fmax(kcl,t.kcl);gauss=fmax(gauss,t.gauss);
            if(s.step){
                double dq=t.total.g*h.dt_s;
                if(dq>0.)add(&u,dq);else add(&d,dq);
                add(&g,dq);
                add(&hjoule,z.heat*h.dt_s);
            }
            if(csv){
                fprintf(csv,"%" PRIu64 ",%.17g,%u,%s",s.step,s.time_s,(unsigned)s.bit_val,regions[z.region]);
                values(csv,v);values(csv,z.dc);values(csv,t.displacement);values(csv,t.total);values(csv,z.q);
                fprintf(csv,",%.17g,%.17g,%.17g\n",t.kcl,t.gauss,z.heat);
                if(ferror(csv))return 74;
            }
            if(inspect&&(s.step<=28||(s.step>=498&&s.step<=528)||s.step==250)){
                fprintf(stderr,"%" PRIu64 " %.9g %.9g %s %.9g %.9g %.9g %.3e\n",s.step,
                        s.time_s*1.e12,v.g,regions[z.region],t.total.g*1.e6,t.total.d*1.e6,t.total.s*1.e6,t.kcl);
            }
            prev=z;
        }
        base+=batch;
    }
    double up=u.x+u.r,down=d.x+d.r,net=g.x+g.r,heat=hjoule.x+hjoule.r;
    if(fgetc(stdin)!=EOF||ferror(stdin)||!isfinite(heat)||!isfinite(net)||!isfinite(up)||!isfinite(down))return 65;
    if(csv&&(fflush(csv)||(csv!=stdout&&fclose(csv))))return 74;
    fprintf(stderr,"{\"samples\":%" PRIu64 ",\"frequency_hz\":%.17g,\"dt_s\":%.17g,"
            "\"cutoff\":%" PRIu64 ",\"triode\":%" PRIu64 ",\"saturation\":%" PRIu64 ","
            "\"max_gate_A\":%.17g,\"min_gate_A\":%.17g,\"max_drain_A\":%.17g,\"min_drain_A\":%.17g,"
            "\"positive_gate_C\":%.17g,\"negative_gate_C\":%.17g,\"net_gate_C\":%.17g,"
            "\"channel_heat_J\":%.17g,\"max_kcl_A\":%.17g,\"max_gauss_C\":%.17g}\n",
            n,h.frequency_hz,h.dt_s,regime[0],regime[1],regime[2],max_g,min_g,max_d,min_d,up,down,net,heat,kcl,gauss);
    return 0;
}
