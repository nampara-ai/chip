#include <gmp.h>
#include <stdint.h>
#include <stdlib.h>
#include <stdio.h>
typedef uint32_t U;
typedef uint64_t V;
void mul32(U *a,U m,U *b,U n,U *out){
 mpz_t A,B;
 mpz_inits(A,B,NULL);
 mpz_import(A,m,-1,4,0,0,a);
 mpz_import(B,n,-1,4,0,0,b);
 mpz_mul(A,A,B);
 size_t used;
 mpz_export(out,&used,-1,4,0,0,A);
 if(used>=m+n)abort();
 mpz_clears(A,B,NULL);
}
U walk(U x,U mask,U jump,U lag,int base,U probe_count,int *q,U count,V *indices,V *costs,U *states){
  U ph=0;
  V t=0;
  for(U i=0;i<count;i++){
    while(t<indices[i]){
      int c=base;
      for(U j=0;j<probe_count;j++){
        int *p=q+4*j;
        U val=x;
        if(p[0]==1)val^=ph;
        else if(p[0]==2){c+=(!(x&p[1]))*p[2];continue;}
        c+=__builtin_parity(val&p[1])*p[2];
      }
      if(lag)ph=x;
      t++;
      if(jump==1)x=(x>>1)^((x&1)?mask:0);
      else x=(x>>2)^((x&1)?mask>>1:0)^((x&2)?mask:0);
      costs[i]+=c;
    }
    if(i)costs[i]+=costs[i-1];
    states[i]=x;
  }
  return x;
}
