#include "cpu_bus.h"

int main(int argc,char **argv){
    Rom rom;
    uint64_t cycles;
    if(argc!=3||!cycles_arg(argv[2],&cycles)||!strcmp(argv[1],"-"))return 64;
    if(!wire_binary(stdin)||!wire_binary(stdout)||!load_rom(&rom,argv[1]))return 65;
    WireHeader h=bus_header(cycles),wire=h;
    wire_header_order(&wire);
    if(!fwrite(&wire,sizeof wire,1,stdout))return 74;
    for(uint64_t i=0;i<=h.total_steps;i++){
        CpuBusSample b=drive_bus(&rom,i);
        bus_order(&b);
        if(!fwrite(&b,sizeof b,1,stdout))return 74;
        if(phase_at(i)==READ_TICK&&i<h.total_steps){
            if(fflush(stdout))return 74;
            int pc=fgetc(stdin);
            if(pc==EOF)return 65;
            address(&rom,(uint8_t)pc);
        }
    }
    return fflush(stdout)?74:0;
}
