#include "../../layer4/jit_compiler.c"

int main(void) {
    for (unsigned i = 0; i < 256; ++i) {
        emit_op_body(stdout,i);
        putchar(0);
    }
    return ferror(stdout) ? 1 : 0;
}
