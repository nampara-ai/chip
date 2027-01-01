#include "schedule.h"
#include <float.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

_Static_assert(sizeof(double)==8 && DBL_MANT_DIG==53,"binary64 packets");

static int rejection(const Cost *cost,const double *original,unsigned index,double value){
    double input[WORDS],snapshot[WORDS];
    memcpy(input,original,sizeof input);
    input[index]=value;
    memcpy(snapshot,input,sizeof snapshot);
    return schedule(cost,input,WORDS)==-1&&!memcmp(input,snapshot,sizeof input);
}
static unsigned malformed(const Cost *cost){
    double input[WORDS]={LANES,11,9,40,15,12,1,3,2000000};
    for(unsigned i=0;i<LANES;i++){
        double *lane=input+HEADER+i*STRIDE;
        lane[0]=9;lane[1]=7;lane[2]=500;lane[3]=350;lane[4]=1;
    }
    const double low[]={1,1,1,0,0,0,0,0,0,1,1,1,0,0,0,0,0};
    const double high[]={LANES,1000000000,11,68719476736.,15,15,1,3,2000000,1000000000,9,65535,500,1,0,0,0};
    unsigned checked=0;
    for(unsigned i=0;i<WORDS;i++){
        if(i>=9&&i<HEADER)continue;
        unsigned j=i<HEADER?i:9+(i-HEADER)%STRIDE;
        if(j>=14)continue;
        const double invalid[]={NAN,INFINITY,-INFINITY,low[j]-1,high[j]+1,input[i]-.5};
        for(unsigned k=0;k<sizeof invalid/sizeof *invalid;k++){
            if(!rejection(cost,input,i,invalid[k]))return 0;
            checked++;
        }
    }
    if(schedule(NULL,input,WORDS)!=-1||schedule(cost,NULL,WORDS)!=-1||
       schedule(cost,input,WORDS-1)!=-1||schedule(cost,input,WORDS+1)!=-1)return 0;
    return checked+4;
}
static int packet(const Cost *cost,const double *input,const double *expected,unsigned index){
    double io[WORDS];
    memcpy(io,input,sizeof io);
    if(schedule(cost,io,WORDS)!=1)return 4;
    if(!(io[13]>=0&&io[13]<=input[8]&&io[13]==(int)io[13]))return 5;
    for(unsigned i=0;i<WORDS;i++){
        if(i==13||io[i]==expected[i])continue;
        if(!isfinite(io[i])||fabs(io[i])>=9007199254740992.||io[i]!=(int64_t)io[i])return 6;
        fprintf(stderr,"mismatch %u %u %.0f %.0f\n",index,i,io[i],expected[i]);
        return 7;
    }
    const int budget=(int)io[13];
    double again[WORDS];
    memcpy(again,input,sizeof again);
    again[8]=budget;
    if(schedule(cost,again,WORDS)!=1||memcmp(again,io,sizeof io))return 8;
    if(budget){
        double saved[WORDS];
        memcpy(again,input,sizeof again);
        again[8]=budget-1;
        memcpy(saved,again,sizeof saved);
        if(schedule(cost,again,WORDS)!=0||memcmp(saved,again,sizeof saved))return 9;
    }
    return 0;
}
int main(void){
    uint8_t bytes[IMAGE];
    Cost cost;
    if(fread(bytes,1,sizeof bytes,stdin)!=IMAGE)return 1;
    if(initialize(NULL,bytes,IMAGE)||initialize(&cost,NULL,IMAGE)||initialize(&cost,bytes,IMAGE-1)||
       initialize(&cost,bytes,IMAGE+1)||!initialize(&cost,bytes,IMAGE))return 2;
    const unsigned invalid=malformed(&cost);
    if(!invalid)return 3;
    unsigned count=0;
    for(;;){
        double input[WORDS],expected[WORDS];
        size_t n=fread(input,1,sizeof input,stdin);
        if(!n&&feof(stdin))break;
        if(n!=sizeof input||fread(expected,1,sizeof expected,stdin)!=sizeof expected)return 10;
        int code=packet(&cost,input,expected,count++);
        if(code)return code;
    }
    if(!count||ferror(stdin))return 11;
    printf("%u %u\n",count,invalid+4);
    return 0;
}
