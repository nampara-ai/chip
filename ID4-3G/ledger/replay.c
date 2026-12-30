#define ID4_WEB
#include "cpu_mna.c"

int main(int argc,char **argv){
    uint64_t cycles;
    if(argc!=3||!cycles_arg(argv[1],&cycles)||(strcmp(argv[2],"0")&&strcmp(argv[2],"1")))return 1;
    if(!wire_binary(stdin)||!wire_binary(stdout)||!start(.1,atoi(argv[2]))||!load_rom(&cpu.rom,"-"))return 2;
    Circuit *a=&cpu.a;
    WireHeader h=bus_header(cycles);
    for(uint64_t step=0;step<=h.total_steps;step++){
        CpuBusSample b=drive_bus(&cpu.rom,step);
        int status=advance(&b);
        if(status<0)return 3;
        double energy[]={a->heat,a->kcl,a->gauss,cpu.supply,cpu.external,cpu.heat,cpu.dq,cpu.error};
        if(fwrite(a->v,sizeof a->v,1,stdout)!=1||fwrite(a->q,sizeof a->q,1,stdout)!=1||
           fwrite(a->r,sizeof a->r,1,stdout)!=1||fwrite(energy,sizeof energy,1,stdout)!=1)return 4;
        if(status){
            State s=snapshot();
            begin_cycle(s);
            address(&cpu.rom,(uint8_t)s.pc);
        }
    }
    return cpu.index==cycles&&!fflush(stdout)?0:5;
}
