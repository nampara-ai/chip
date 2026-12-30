#define ID4_WEB
#include "../cpu_mna.c"

#define API(name) __attribute__((export_name(#name)))
static uint64_t step;
static double trace[1000][6],report[12];
static unsigned observed[4];
static int probe;

API(boot) int boot(int matched){
    step=0;
    probe=pin_r[0];
    memset(report,0,sizeof report);
    memset(observed,0,sizeof observed);
    memset(trace,0,sizeof trace);
    return start(.1,matched)?NC:0;
}
API(image) uint8_t *image(void){return cpu.rom.image;}
API(label) const char *label(int i){return i>=0&&i<NC?labels[i]:NULL;}
API(select_pin) int select_pin(int i){
    if(i<0||i>=NC)return 0;
    probe=i;
    return 1;
}
API(samples) double *samples(void){return trace[0];}
API(metrics) double *metrics(void){return report;}
API(state) unsigned *state(void){return observed;}
API(pins) double *pins(void){return cpu.a.v;}
API(tick) int tick(int limit){
    for(int n=0;n<limit;n++){
        CpuBusSample bus=drive_bus(&cpu.rom,step);
        int status=advance(&bus);
        if(status<0)return status;
        if(step>FETCH_TICK){
            double *row=trace[(step-FETCH_TICK-1)%1000];
            row[0]=bus.clock;
            row[1]=cpu.a.v[probe];
            row[2]=cpu.a.r[VDD]*.001;
            row[3]=cpu.a.kcl*.001;
            row[4]=cpu.a.gauss*1.e-15;
            row[5]=cpu.a.heat*.001;
        }
        step++;
        if(status){
            State s=snapshot();
            observed[0]=packed(s);
            observed[1]=(unsigned)s.ram;
            observed[2]=(unsigned)(s.ram>>32);
            observed[3]=cpu.code;
            double result[]={cpu.supply,cpu.external,cpu.heat,cpu.dq,cpu.error,cpu.window,
                cpu.margin-.3,cpu.a.peak*.001,cpu.a.peak_q*1.e-15,(double)cpu.index,cpu.cycle_pc,(double)(step-1)};
            memcpy(report,result,sizeof result);
            begin_cycle(s);
            address(&cpu.rom,(uint8_t)s.pc);
            return status;
        }
    }
    return 0;
}
