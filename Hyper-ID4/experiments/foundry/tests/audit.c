#include "plan.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

int main(void){
    uint8_t image[HEADER+STRIDE*256],io[PACKET],expected[PACKET];
    unsigned count=0;
    while(fread(image,1,HEADER,stdin)==HEADER){
        size_t rows=image[0]==1?16:256;
        if(fread(image+HEADER,STRIDE,rows,stdin)!=rows)return 1;
        size_t bytes=HEADER+STRIDE*rows;
        if(load_plan(image,bytes-1))return 2;
        Plan *p=load_plan(image,bytes);
        if(!p)return 3;
        int n=fgetc(stdin);
        if(n<1)return 4;
        for(int j=0;j<n;j++){
            if(fread(io,1,PACKET,stdin)!=PACKET||fread(expected,1,PACKET,stdin)!=PACKET)return 5;
            if(!execute(p,io,PACKET-1)||execute(p,io,PACKET))return 6;
            if(memcmp(io,expected,32)||memcmp(io+ELAPSED,expected+ELAPSED,PACKET-ELAPSED)){
                fprintf(stderr,"different result at case %u\n",count);
                return 7;
            }
            count++;
        }
        release_plan(p);
    }
    printf("%u\n",count);
    return count?0:8;
}
