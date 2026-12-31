#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdlib.h>

int main(void) {
    unsigned n, left, mask, x, base, count, m[32], z[32], d[32];
    uint64_t query[4], t = 0;
    if (scanf("%u%u%u%u%u%u",&n,&left,&mask,&x,&base,&count)!=6 || n>24 || count>32) return 1;
    for (unsigned i=0;i<count;i++)
        if (scanf("%u%u%u",&m[i],&z[i],&d[i])!=3) return 2;
    for (unsigned i=0;i<4;i++)
        if (scanf("%"SCNu64,&query[i])!=1) return 3;
    unsigned initial=x, period=(1u<<n)-1;
    unsigned char *seen=calloc((period+1)/8,1);
    if (!seen) return 4;
    for (unsigned k=0;k<period;k++) {
        if (!x || x>period || (seen[x/8] & (1u<<(x%8)))) return 5;
        seen[x/8] |= 1u<<(x%8);
        unsigned price=base;
        for (unsigned i=0;i<count;i++) price += (((x&m[i])==0)==z[i])*d[i];
        for (unsigned i=0;i<4;i++)
            if (t<=query[i] && query[i]<t+price)
                printf("%u %u %u %"PRIu64" %u\n", i,k,x,t,price);
        t+=price;
        if (left) x=((x<<1)&period)^((x>>(n-1))*mask);
        else x=(x>>1)^((x&1)*mask);
    }
    free(seen);
    if (x!=initial) return 6;
    printf("%"PRIu64"\n",t);
}
