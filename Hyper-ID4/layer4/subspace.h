#ifndef ID4_SUBSPACE_H
#define ID4_SUBSPACE_H

static bool stream_span(const Stream *s, uint32_t *columns, uint32_t *feedback) {
    unsigned d=s->width/2;
    uint32_t pivots[WS_MAX]={0}, tags[WS_MAX]={0};
    Stream q=*s;
    for (unsigned i=0;i<=d;++i) {
        uint32_t x=q.seed, tag=1U<<i;
        while (x) {
            unsigned k=__builtin_ctz(x);
            if (!pivots[k]) {
                pivots[k]=x;
                tags[k]=tag;
                break;
            }
            x^=pivots[k];
            tag^=tags[k];
        }
        if (!x) {
            *feedback=tag^(1U<<i);
            return i==d && (*feedback&1U);
        }
        if (i==d) return false;
        columns[i]=q.seed;
        q.seed=stream_advance(&q,(1U<<d)+1);
    }
    return false;
}

static unsigned stream_spectrum(const Stream *s, int32_t *a) {
    unsigned n=1U<<__builtin_popcount(s->domain);
    for (unsigned i=0;i<n;++i) a[i]=s->cost[i];
    for (unsigned b=1;b<n;b*=2) {
        for (unsigned k=0;k<n;k+=2*b) for (unsigned j=k;j<k+b;++j) {
            int32_t x=a[j],y=a[j+b];
            a[j]=x+y;
            a[j+b]=x-y;
        }
    }
    unsigned terms=0;
    for (unsigned i=1;i<n;++i) terms+=a[i]!=0;
    return terms;
}

static void stream_transform(FILE *fp, const Stream *s, const uint32_t *columns, uint32_t feedback,
                             const int32_t *a) {
    unsigned d=s->width/2, scale=1U<<__builtin_popcount(s->domain);
    fprintf(fp,"enum {WS_D=%u,WS_BINS=1<<WS_D,WS_SCALE=%u,WS_REDUCE=%u,WS_BASE=%d};\n",
            d,scale,feedback,a[0]);
    fputs("static int ws_fill(int64_t *hist){uint32_t p[WS_N]={",fp);
    for (unsigned i=0;i<s->width;++i) {
        unsigned bits=0;
        for (unsigned j=0;j<d;++j) bits|=((columns[j]>>i)&1U)<<j;
        fprintf(fp,"%u,",bits);
    }
    fputs("};\n",fp);
    WS_CODE(
        for(unsigned part=0;part<WS_PANELS;++part){
            for(unsigned j=0;j<WS_BINS;++j)hist[j]=0;
            unsigned len=WS_K+(part+1==WS_PANELS);
            uint32_t v[WS_D]={0};
            for(unsigned i=0;i<WS_N;++i)
                for(unsigned j=0;j<WS_D;++j)v[j]|=((p[i]>>j)&1U)<<i;
            for(unsigned i=0;i<len;++i){
    );
    for (unsigned u=1;u<scale;++u) if (a[u]) {
        uint32_t mask=(uint32_t)stream_expand(u,s->domain);
        fputs("hist[0",fp);
        for (;mask;mask&=mask-1) fprintf(fp,"^p[%d]",__builtin_ctz(mask));
        fprintf(fp,"]+=%d;\n",a[u]);
    }
    for (unsigned j=0;j<s->width;++j) {
        fprintf(fp,"uint32_t y%u=0",j);
        for (uint32_t m=s->row[j];m;m&=m-1) fprintf(fp,"^p[%d]",__builtin_ctz(m));
        fputs(";\n",fp);
    }
    for (unsigned j=0;j<s->width;++j) fprintf(fp,"p[%u]=y%u;\n",j,j);
    WS_CODE(
            }
            for(unsigned b=1;b<WS_BINS;b*=2)
                for(unsigned k=0;k<WS_BINS;k+=2*b)
                    for(unsigned i=k;i<k+b;++i){
                        int64_t a=hist[i],c=hist[i+b];
                        hist[i]=a+c;
                        hist[i+b]=a-c;
                    }
            unsigned h=1;
            for(unsigned k=part;k<WS_COUNT;k+=WS_PANELS){
                if(!h || (k>part && h==1))return 0;
                int64_t cost=hist[h]+(int64_t)WS_BASE*len;
                if(cost<=0 || cost%WS_SCALE || cost>(int64_t)WS_SCALE*len*WS_LIMIT)return 0;
                uint32_t x=0;
                for(unsigned bits=h;bits;bits&=bits-1)x^=v[__builtin_ctz(bits)];
                ws_points[k]=(WsPoint){x,(int32_t)(cost/WS_SCALE)};
                h<<=1;
                if(h>=WS_BINS)h^=WS_BINS|WS_REDUCE;
            }
            if(h!=1)return 0;
        }
        return 1;
    }
    static void ws_build(void){
        uint64_t start=ws_ns(),total=0;
        int64_t *hist=malloc(WS_BINS*sizeof *hist);
        if(!hist)return;
        int ok=ws_fill(hist);
        free(hist);
        if(!ok || ws_points[0].x!=ws_seed)return;
        for(unsigned j=0;j<WS_COUNT;++j){
            int64_t delta=(int64_t)total-(int64_t)ws_nominal(j);
            if(delta<INT32_MIN || delta>INT32_MAX || !ws_points[j].x)return;
            total+=(unsigned)ws_points[j].delta;
            ws_points[j].delta=(int32_t)delta;
            unsigned slot=ws_find(ws_points[j].x);
            if(ws_slots[slot])return;
            ws_slots[slot]=j+1;
            if(delta<ws_min)ws_min=delta;
            if(delta>ws_max)ws_max=delta;
        }
        if(total!=((uint64_t)ws_stride<<(WS_N-WS_LOG_PRICE))-ws_price(0))return;
        ws_lap=total;
        uint64_t end=ws_ns();
        atomic_store(&id4_stream_build_ns,end>=start?end-start:0);
        atomic_store(&id4_stream_kind,2);
        atomic_store(&id4_stream_bytes,sizeof ws_points+sizeof ws_slots);
    }
    );
}

#endif
