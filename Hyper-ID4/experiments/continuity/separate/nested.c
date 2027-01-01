#include <stdint.h>

int main(void) {
    volatile uint8_t r7 = 6;
    while (r7-- > 0) {
        volatile uint8_t r6 = 15;
        while (r6-- > 0) {
            volatile uint8_t r5 = 16;
            while (r5-- > 0) {
                volatile uint8_t r4 = 16;
                while (r4-- > 0) {
                    volatile uint8_t r3 = 16;
                    while (r3-- > 0) {
                        volatile uint8_t r2 = 16;
                        while (r2-- > 0) {
                            volatile uint8_t r1 = 16;
                            while (r1-- > 0) {
                                volatile uint8_t r0 = 16;
                                while (r0-- > 0) {
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    return 0;
}
