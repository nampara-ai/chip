#include "cpu_bus.h"
#include "src/nodal.h"

typedef struct {
    uint64_t ram;
    unsigned pc,reg,flags;
} State;
typedef struct {
    Circuit a;
    Rom rom;
    double supply,external,heat,dq,error,settled,margin,window,lo,hi;
    uint64_t index;
    unsigned cycle_pc,code,sample,ready;
} Core;
static Core cpu;

static uint64_t bits(const int *bus,int n){
    uint64_t b=0;
    for(int i=0;i<n;i++)if(cpu.a.v[bus[i]]>.5)b|=UINT64_C(1)<<i;
    return b;
}
static double confidence(const int *bus,int n){
    double v=1.;
    for(int i=0;i<n;i++)v=fmin(v,fabs(cpu.a.v[bus[i]]-.5));
    return v;
}
static State snapshot(void){
    return (State){bits(pin_ram,64),(unsigned)bits(pin_pc,8),(unsigned)bits(pin_r,16),(unsigned)bits(pin_flags,4)};
}
static unsigned packed(State s){return s.pc|(s.reg<<8)|(s.flags<<24);}
static bool start(double cap,bool matched){
    memset(&cpu,0,sizeof cpu);
    cpu.margin=.5;
    cpu.hi=1.;
    if(!setup(&cpu.a,cap,matched)||!id4_solve(&cpu.a,0.))return false;
    cpu.a.updates=0;
    return true;
}

static void begin_cycle(State s){
    cpu.cycle_pc=s.pc;
    cpu.supply=cpu.external=cpu.heat=cpu.dq=cpu.error=0.;
    cpu.window=(READ_TICK+1.)/3.;
    cpu.ready=0;
    cpu.a.peak=cpu.a.peak_q=0.;
}
static bool integrate(const CpuBusSample *b,double h){
    Circuit *a=&cpu.a;
    a->v[CLK]=b->clock;
    a->v[CLKB]=1.-b->clock;
    a->v[RESET]=b->reset;
    memcpy(a->v+I0,b->instr,sizeof b->instr);
    double old[NC];
    memcpy(old,a->q0,sizeof old);
    if(!id4_solve(a,h))return false;
    double supply=a->r[VDD],external=0.,dq=0.;
    for(int j=0;j<NC;j++){
        double v=a->v[j];
        if(j>=CLK)external+=v*a->r[j];
        dq+=v*(a->q0[j]-old[j]);
        cpu.lo=fmin(cpu.lo,v);
        cpu.hi=fmax(cpu.hi,v);
    }
    cpu.supply+=supply/h;
    cpu.external+=external/h;
    cpu.heat+=a->heat/h;
    cpu.dq+=dq;
    cpu.error+=(supply+external-a->heat)/h-dq;
    return true;
}
static int advance_at(const CpuBusSample *b,int phase,int scale){
    if(!integrate(b,3.*scale))return -1;
    if(phase==175*scale){
        cpu.code=(unsigned)bits(pin_instr,8);
        if(confidence(pin_instr,8)<.3)return -2;
    }
    if(phase>READ_TICK*scale&&phase<=987*scale&&b->step>(uint64_t)FETCH_TICK*scale){
        unsigned d=(unsigned)bits(pin_din,28);
        bool stable=confidence(pin_din,28)>=.3&&confidence(pin_ram,64)>=.3;
        if(d!=cpu.sample||!stable)cpu.window=(phase+1)/(3.*scale);
        cpu.sample=d;
        cpu.ready=phase==987*scale;
        if(cpu.ready&&!stable)return -3;
    }
    if(phase!=READ_TICK*scale)return 0;
    State s=snapshot();
    cpu.margin=fmin(fmin(confidence(pin_pc,8),confidence(pin_r,16)),fmin(confidence(pin_flags,4),confidence(pin_ram,64)));
    if(cpu.margin<.3)return -4;
    if(b->step==(uint64_t)FETCH_TICK*scale)return packed(s)||s.ram?-5:1;
    if(!cpu.ready||packed(s)!=cpu.sample)return -6;
    cpu.settled=fmax(cpu.settled,cpu.window);
    cpu.index++;
    return 2;
}

static int advance(const CpuBusSample *b){
    return advance_at(b,phase_at(b->step),1);
}

#ifndef ID4_WEB
#if defined(__unix__) || defined(__APPLE__)
#include <sys/stat.h>
static bool same_file(const char *out,const char *in){
    struct stat x,y;
    if(!strcmp(out,"-"))return !strcmp(in,"-");
    return !stat(out,&x)&&!(!strcmp(in,"-")?fstat(0,&y):stat(in,&y))&&
           x.st_dev==y.st_dev&&x.st_ino==y.st_ino;
}
#else
static bool same_file(const char *out,const char *in){return !strcmp(out,in);}
#endif
static FILE *csv;
static void ports(bool names){
    const int *const groups[]={pin_instr,pin_pc,pin_r,pin_flags,pin_a,pin_b,pin_wb,pin_ram};
    const int width[]={8,8,16,4,4,4,4,64};
    for(int g=0;g<8;g++)for(int j=0;j<width[g];j++){
        int i=groups[g][j];
        if(names)fprintf(csv,",%s_V",labels[i]);
        else fprintf(csv,",%.17g",cpu.a.v[i]);
    }
    fputc('\n',csv);
}
static void telemetry(const CpuBusSample *b){
    Circuit *a=&cpu.a;
    fprintf(csv,"%" PRIu64 ",%.17g,%.17g,%.17g,1,0,%.17g,%.17g,%.17g,%.17g",
        b->step,b->time_s,b->clock,b->reset,a->r[VDD]*.001,a->heat*.001,a->kcl*.001,a->gauss*1e-15);
    ports(false);
}
static void report(State s){
    fprintf(stderr,"{\"cycle\":%" PRIu64 ",\"address\":%u,\"instruction\":%u,\"pc\":%u,\"registers\":%u,\"flags\":%u,\"ram\":\"%016" PRIx64 "\","
            "\"margin_V\":%.14g,\"data_ready_ps\":%.14g,\"vdd_fJ\":%.14g,\"inputs_fJ\":%.14g,\"heat_fJ\":%.14g,\"charge_work_fJ\":%.14g,"
            "\"balance_fJ\":%.14g,\"peak_kcl_A\":%.14g,\"peak_gauss_C\":%.14g}\n",
            cpu.index,cpu.cycle_pc,cpu.code,s.pc,s.reg,s.flags,s.ram,cpu.margin-.3,cpu.window,
            cpu.supply,cpu.external,cpu.heat,cpu.dq,cpu.error,cpu.a.peak*.001,cpu.a.peak_q*1e-15);
}
int main(int argc,char **argv){
    uint64_t cycles=0;
    const char *image=NULL,*path=NULL;
    bool matched=true,pipe=false,summary=false;
    double cap=.1;
    const Option options[]={
        {"--summary-only",.flag=&summary},{"--pipe",.flag=&pipe},
        {"--nominal",.flag=&matched,.clear=true},{"--matched",.flag=&matched},
        {"--rom",.text=&image},{"--csv",.text=&path},
        {"--cycles",.count=&cycles,.limit=CPU_CYCLE_LIMIT},{"--storage-ff",.unit=&cap},{0}
    };
    if(!parse_args(argc,argv,options))return 64;
    if((pipe&&(image||cycles||(!summary&&(!path||!strcmp(path,"-")))))||(!pipe&&(!image||!cycles))||
       (path&&(summary||same_file(path,pipe?"-":image))))return 64;
    if(!start(cap,matched))return 1;
    WireHeader h;
    if(pipe){
        if(!wire_binary(stdin)||!wire_binary(stdout)||fread(&h,sizeof h,1,stdin)!=1)return 65;
        wire_header_order(&h);
        if(h.total_steps<FETCH_TICK+1000)return 65;
        cycles=(h.total_steps-FETCH_TICK)/1000;
        WireHeader want=bus_header(cycles);
        if(memcmp(&h,&want,sizeof h))return 65;
    }else{
        if(!strcmp(image,"-")&&!wire_binary(stdin))return 65;
        if(!load_rom(&cpu.rom,image))return 65;
        h=bus_header(cycles);
    }
    if(!summary){
        csv=path&&strcmp(path,"-")?fopen(path,"w"):stdout;
        if(!csv)return 73;
        fputs("step,time_s,clk_V,reset_V,VDD_V,VSS_V,IDD_A,heat_W,kcl_A,gauss_C",csv);
        ports(true);
    }
    double peak=0.,gauss=0.,energy=0.,input=0.;
    for(uint64_t step=0;step<=h.total_steps;step++){
        CpuBusSample b;
        if(pipe){
            if(fread(&b,sizeof b,1,stdin)!=1)return 65;
            bus_order(&b);
            if(!valid_bus(&b,step,&cpu.rom,cpu.cycle_pc))return 65;
        }else b=drive_bus(&cpu.rom,step);
        int status=advance(&b);
        if(status<0){
            fprintf(stderr,"{\"failure\":%d,\"step\":%" PRIu64 ",\"node\":\"%s\",\"residual_A\":%.14g,\"pc\":%u,\"expected_pins\":%u,\"captured_pins\":%u,\"margin_V\":%.14g}\n",
                status,step,labels[cpu.a.worst],cpu.a.kcl*.001,cpu.cycle_pc,cpu.sample,packed(snapshot()),cpu.margin-.3);
            return 1;
        }
        if(csv){telemetry(&b);if(ferror(csv))return 74;}
        if(!status)continue;
        peak=fmax(peak,cpu.a.peak);gauss=fmax(gauss,cpu.a.peak_q);
        State s=snapshot();
        if(status==2){
            report(s);energy+=cpu.supply;input+=cpu.external;
        }
        begin_cycle(s);
        if(step<h.total_steps){
            if(pipe){if(fputc(s.pc,stdout)==EOF||fflush(stdout))return 74;}
            else address(&cpu.rom,(uint8_t)s.pc);
        }
    }
    if(csv&&(fflush(csv)||(csv!=stdout&&fclose(csv))))return 74;
    if(pipe&&(fgetc(stdin)!=EOF||ferror(stdin)))return 65;
    fprintf(stderr,"{\"ok\":1,\"cycles\":%" PRIu64 ",\"steps\":%" PRIu64 ",\"nodes\":%d,\"transistors\":%d,\"matched\":%d,"
            "\"storage_fF\":%.14g,\"newton\":%" PRIu64 ",\"max_ready_ps\":%.14g,\"mean_vdd_fJ\":%.14g,\"mean_inputs_fJ\":%.14g,"
            "\"min_internal_V\":%.14g,\"max_internal_V\":%.14g,\"peak_kcl_A\":%.14g,\"peak_gauss_C\":%.14g}\n",
            cpu.index,cpu.a.updates,NC,NF,matched,cap,cpu.a.solves,cpu.settled,energy/cycles,input/cycles,cpu.lo,cpu.hi,peak*.001,gauss*1e-15);
    return cpu.index==cycles?0:1;
}
#endif
