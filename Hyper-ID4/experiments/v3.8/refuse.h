#include <stdlib.h>
unsigned refused;
static void *refuse_alloc(size_t bytes) {
    (void)bytes;
    ++refused;
    return NULL;
}
#define malloc(n) refuse_alloc(n)
#define calloc(k,n) refuse_alloc((k)*(n))
