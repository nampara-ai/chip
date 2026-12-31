#include <inttypes.h>
#include <stdio.h>
#include "hyper_id4.h"

int main(void) {
    const uint8_t image[] = {0x97, 0xa4, 0x11};
    Id4Rom rom;
    id4_rom_init(&rom, image, sizeof image);
    Id4State scalar = id4_state_zero();
    Id4State native = scalar;
    Id4JitModule jit = {0};
    if (!jit_compile_rom(&jit, &rom)) {
        fputs("Could not build the JIT module\n", stderr);
        return 1;
    }
    for (size_t i = 0; i < sizeof image; ++i) {
        scalar = id4_step_rom(scalar, &rom);
        jit.fn(&native, 1);
        if (!id4_state_eq(native, scalar)) {
            jit_free(&jit);
            return 1;
        }
    }
    jit_free(&jit);
    printf("Hyper-ID4 %s  PC=%u  registers=%04x  flags=%x  RAM=%016" PRIx64 "\n",
           HYPER_ID4_VERSION, native.pc, native.regs, native.flags, native.ram);
    return !(native.pc == 3 && native.regs == 0x007e && native.flags == 12 && !native.ram);
}
