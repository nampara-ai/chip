#define main archived_checks
#include "../v3.5/checks.c"
#undef main

int main(int argc, char **argv) {
    if (argc < 2) return 1;
    calibrate();
    printf("calibration %" PRIu64 "\n",calibrated);
    char hex[513];
    while (scanf("%512s",hex) == 1) {
        size_t size = strlen(hex)/2;
        if (!size || size*2 != strlen(hex)) fail("image length");
        uint8_t code[256];
        for (size_t j = 0; j < size; ++j)
            if (sscanf(hex+2*j,"%2hhx",code+j) != 1) fail("bad image");
        id4_rom_init(&image,code,size);
        Id4State s = {0};
        unsigned total = 0;
        for (int i = 1; i < argc; ++i) {
            unsigned target = strtoul(argv[i],NULL,10);
            if (target <= total) fail("nonascending requests");
            s = forward(s,target-total);
            total = target;
            printf("%u %u %u %u %" PRIu64 "\n",target,s.pc,s.regs,s.flags,s.ram);
        }
    }
    return ferror(stdin) || ferror(stdout);
}
