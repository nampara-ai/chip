#include "layer4/jit_compiler.c"
#include <assert.h>

int main(void) {
    unsigned head;
    char raw[513];
    while(scanf("%u%512s",&head,raw)==2) {
        size_t n=strlen(raw)/2;
        uint8_t bytes[256];
        assert(n && head<256);
        for(size_t i=0;i<n;++i)assert(sscanf(raw+2*i,"%2hhx",bytes+i)==1);
        Id4Rom rom;
        id4_rom_init(&rom,bytes,n);
        Flow g;
        Wiring out;
        Stream s={0};
        Controller c={0};
        ComponentPlan p={0};
        int32_t coeff[1<<WS_INPUTS];
        bool small=controller_domain(&c,&rom,head);
        bool flow=compile_flow(&g,&rom,head,&out);
        bool projection=flow && stream_extract(&s,&g,&out,&rom,head);
        bool full=projection && s.width>=WS_LOG && s.seed && stream_orbit(&s);
        bool parts=projection && !full && cp_plan(&p,&s,coeff);
        printf("%u %u %u %u %u %u %u %u %u %u %u %u %u %u\n",head,c.bits,small,flow,
               projection,s.width,full,parts,p.period,p.tail,p.factors,p.span,p.blocks,p.rank);
    }
    return 0;
}
