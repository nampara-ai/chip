#include <assert.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdlib.h>
#include <stdio.h>

typedef struct {
    uint32_t offset, index;
} Mark;

static int earlier(const void *a, const void *b) {
    const Mark *x=a, *y=b;
    return (x->offset>y->offset)-(x->offset<y->offset);
}

static uint32_t advance(uint32_t x, uint32_t mask) {
    return (x>>1)^((0u-(x&1u))&mask);
}

int main(void) {
    unsigned bits, n;
    uint32_t seed, mask;
    assert(scanf("%u %"SCNu32" %"SCNu32" %u",&bits,&seed,&mask,&n)==4);
    assert(bits>0 && bits<=32 && n>0 && seed && seed<(UINT64_C(1)<<bits));
    assert((mask>>(bits-1))==1u);
    uint32_t x=seed;
    uint64_t period=0;
    do {
        x=advance(x,mask);
        ++period;
        assert(x && period<(UINT64_C(1)<<bits));
    } while (x!=seed);
    Mark *q=calloc(n,sizeof *q);
    uint32_t *out=calloc(n,sizeof *out);
    assert(q && out);
    for (unsigned i=0;i<n;++i) {
        uint64_t k;
        assert(scanf("%"SCNu64,&k)==1);
        q[i]=(Mark){k%period,i};
    }
    qsort(q,n,sizeof *q,earlier);
    uint32_t offset=0;
    for (unsigned i=0;i<n;++i) {
        while (offset<q[i].offset) {
            ++offset;
            x=advance(x,mask);
        }
        out[q[i].index]=x;
    }
    printf("%"PRIu64" %"PRIu32"\n",period,offset);
    for (unsigned i=0;i<n;++i) printf("%"PRIu32"\n",out[i]);
    free(q);
    free(out);
    return 0;
}
