#define ID4_WEB
#include "../cpu_mna.c"

static double clamp(double v){return fmin(1.,fmax(0.,v));}
static CpuBusSample sample(const Rom *rom,int t,int scale){
    int p=(t+scale*(1000-RISE_TICK))%(1000*scale);
    int u=p<250*scale?p:p<750*scale?500*scale-p:p-1000*scale;
    double clk=clamp((25*scale+2*u)/(50.*scale));
    double reset=clamp((425*scale-t)/(25.*scale));
    double f=p<=READ_TICK*scale?1.:clamp((p-150*scale)/(25.*scale));
    CpuBusSample b={(uint64_t)t,t/(3.e12*scale),clk,reset,{0}};
    for(int j=0;j<8;j++){
        int x=(rom->from>>j)&1,y=(rom->to>>j)&1;
        b.instr[j]=x+(y-x)*f;
    }
    return b;
}
int main(int argc,char **argv){
    if(argc!=3)return 64;
    uint64_t n;
    if(!cycles_arg(argv[2],&n)||n>8||(n&(n-1)))return 64;
    int k=(int)n;
    if(!start(.1,true)||!load_rom(&cpu.rom,argv[1]))return 1;
    for(int t=0;t<=(4000+FETCH_TICK)*k;t++){
        CpuBusSample b=sample(&cpu.rom,t,k);
        int phase=(t+(1000-RISE_TICK)*k)%(1000*k);
        if(k==1){
            if(advance(&b)<0)return 1;
        }else{
            if(!integrate(&b,3.*k))return 1;
            if(t>k*FETCH_TICK&&phase>READ_TICK*k&&phase<=987*k){
                unsigned d=(unsigned)bits(pin_din,28);
                if(d!=cpu.sample||confidence(pin_din,28)<.3||confidence(pin_ram,64)<.3){
                    cpu.window=(phase+1)/(3.*k);
                    cpu.sample=d;
                }
                if(phase==987*k&&(confidence(pin_din,28)<.3||confidence(pin_ram,64)<.3))return 1;
            }
        }
        if(phase!=READ_TICK*k)continue;
        State s=snapshot();
        if(confidence(pin_flags,4)<.3||confidence(pin_pc,8)<.3||
           confidence(pin_r,16)<.3||confidence(pin_ram,64)<.3||packed(s)!=cpu.sample)return 1;
        if(t>k*FETCH_TICK){
            printf("{\"pc\":%u,\"registers\":%u,\"flags\":%u,\"ram\":%" PRIu64 ","
                   "\"ready_ps\":%.17g,\"vdd_fJ\":%.17g,\"inputs_fJ\":%.17g,\"balance_fJ\":%.17g,"
                   "\"kcl_A\":%.17g,\"gauss_C\":%.17g}\n",
                   s.pc,s.reg,s.flags,s.ram,cpu.window,cpu.supply,cpu.external,cpu.error,
                   cpu.a.peak*.001,cpu.a.peak_q*1.e-15);
        }
        begin_cycle(s);
        cpu.window=(READ_TICK*k+1)/(3.*k);
        address(&cpu.rom,(uint8_t)s.pc);
    }
    return 0;
}
