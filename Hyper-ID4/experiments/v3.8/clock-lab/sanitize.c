#include "blocks.c"
#include "experiments/v3.7/oracle.c"

int main(int argc,char **argv) {
    assert(argc==STREAMS+2 && read_marks(argv[1]));
    for(unsigned k=0;k<STREAMS;k++){
        const char *hex=argv[2+k];
        unsigned n=strlen(hex)/2;
        uint8_t raw[256]={0};
        assert(n<=256);
        for(unsigned i=0;i<n;i++)assert(sscanf(hex+2*i,"%2hhx",raw+i)==1);
        assert(start(raw,n));
        uint64_t metrics[10];
        construct(metrics);
        assert(compare_scalar(19,1024));
        for(unsigned i=0;i<2048;i++){
            uint64_t t=i<256?i:i==256?UINT64_MAX:id4_mix64(i);
            Machine before={0};
            Return want;
            assert(check_ref(k,0,&before,raw,t,&want));
            uint64_t r,d;
            Id4State got=query(&model,t,&r,&d);
            assert(got.ram==want.end.ram && got.pc==want.end.pc && got.regs==want.end.regs && got.flags==want.end.flags);
            assert(r==want.rounds && d==want.debit);
        }
        dispose();
    }
    puts("2048 state, return and clock checks per program passed");
}
