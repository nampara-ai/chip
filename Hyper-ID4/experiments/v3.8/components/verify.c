#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int tapped(const char *cmd) {
    const char *end=strstr(cmd," -o "), *start=end;
    assert(end);
    while (start>cmd && start[-1]!=' ') --start;
    char path[512]={0};
    assert(end-start>0 && (size_t)(end-start)<sizeof path);
    memcpy(path,start,(size_t)(end-start));
    FILE *f=fopen(path,"a+");
    assert(f);
    rewind(f);
    char row[8192];
    int found=0;
    while (fgets(row,sizeof row,f))
        if (strstr(row,"id4_component_plan[]")) found=1;
    assert(!fseek(f,0,SEEK_END));
    if (found) fputs("\nvoid see(uint64_t **p,uint32_t **w){*p=cp_prefix;*w=cp_words;}\n",f);
    assert(!fclose(f));
    return system(cmd);
}
#define system tapped
#include "layer4/jit_compiler.c"
#undef system

typedef uint64_t U;
typedef uint32_t W;
typedef struct {U t;W x,y;} Point;
typedef struct {W mask;int mode,delta;} Term;
enum { GAP=4093 };
static struct {
    W seed,feedback;
    int step,base,terms,width,left,lag;
    unsigned head,setup,lanes[8];
    Term observation[4];
    Id4Rom rom;
    Id4State initial;
    Point *samples;
    unsigned ns;
    U first,lap,period;
} data;

static W next(W x) {
    W y=x>>data.step;
    if (x&1) y^=data.feedback>>(data.step-1);
    if (data.step==2 && (x&2)) y^=data.feedback;
    return y;
}

static W prev(W x) {
    W result=0;
    unsigned n=0;
    for (W b=0;b<(1U<<data.step);++b) {
        W correction=next(b);
        W y=((x^correction)<<data.step)|b;
        if (next(y)==x && !(y&~(UINT32_MAX>>(32-data.width)))) {
            result=y;
            ++n;
        }
    }
    assert(n==1);
    return result;
}

static unsigned price(W x,W y) {
    int total=data.base;
    for (int j=0;j<data.terms;++j) {
        Term q=data.observation[j];
        W val=q.mask&(q.mode==1 ? x^y : x);
        total+=q.delta*(q.mode==2 ? val==0 : __builtin_parity(val));
    }
    assert(total>0 && total<=256);
    return (unsigned)total;
}

static Point walk(Point p) {
    return (Point){p.t+price(p.x,p.y),next(p.x),p.x};
}

static unsigned nibble(W x,unsigned i) {
    unsigned v=(x>>(4*i))&15;
    if (!data.left) return v;
    return (v&1)*8+(v&2)*2+(v&4)/2+(v&8)/8;
}

static U memory(W x,W y) {
    U ram=0;
    for (unsigned j=0;j<((unsigned)data.width+3)/4;++j)
        ram|=(U)nibble(x,j)<<(4*data.lanes[j]);
    if (data.lag>=0) {
        unsigned at=0;
        while (at<8 && data.lanes[at]!=(data.rom.bytes[data.head]&15)) ++at;
        assert(at<8);
        ram|=(U)nibble(y,at)<<(4*data.lag);
    }
    return ram;
}

static W gather(U ram,U core) {
    W v=0,bit=1;
    for (unsigned i=0;i<64;++i) if ((core>>i)&1) {
        if ((ram>>i)&1) v|=bit;
        bit<<=1;
    }
    return v;
}

static void sweep(const W *plan,U core,U *prefix,W *words) {
    U transient=plan[1], span=plan[3], blocks=plan[4], marker=transient;
    assert(transient<2 && plan[0]==data.period && span*blocks==data.period);
    data.samples=calloc(data.period/GAP+2,sizeof(Point));
    assert(data.samples);
    Point a={0,data.seed,0};
    U start=0,index=0;
    for (U i=0;i<=data.period+1;++i) {
        if (i==1) data.first=a.t;
        if (i>=1 && i<data.period+1 && !((i-1)%GAP))
            data.samples[data.ns++]=a;
        if (i>0 && i<=data.period) assert((a.x==data.seed)==(i==data.period));
        if (i==marker) {
            if (!index) start=a.t;
            assert(prefix[index]==a.t-start);
            if (index<blocks) assert(words[index]==gather(memory(a.x,a.y),core));
            marker+=span;
            ++index;
        }
        if (i==data.period+1) {
            assert(a.x==next(data.seed) && a.y==data.seed);
            data.lap=a.t-data.first;
            break;
        }
        a=walk(a);
    }
    assert(data.lap==prefix[blocks] && index==blocks+1);
}

static Id4State scalar(Id4State s,U n) {
    while (n--) s=id4_step_rom(s,&data.rom);
    return s;
}

static Point position(U t,U *n) {
    if (t<data.first) { *n=0;return (Point){0,data.seed,0}; }
    U q=(t-data.first)/data.lap;
    U r=t-q*data.lap;
    unsigned lo=0,hi=data.ns;
    while (lo+1<hi) {
        unsigned m=lo+(hi-lo)/2;
        if (data.samples[m].t<=r) lo=m;
        else hi=m;
    }
    Point a=data.samples[lo];
    *n=q*data.period+(U)lo*GAP+1;
    while (a.t+price(a.x,a.y)<=r) {
        a=walk(a);
        ++*n;
    }
    a.t+=q*data.lap;
    return a;
}

static Id4State answer(U t) {
    if (t<=4096) return scalar((Id4State){0},t);
    t-=data.setup;
    U n;
    Point a=position(t,&n);
    assert(n>=3);
    Id4State s=data.initial;
    W x=prev(prev(prev(a.x)));
    s.ram=memory(x,0);
    for (unsigned k=0;k<3;k++) {
        unsigned r=0;
        do { s=id4_step_rom(s,&data.rom); assert(++r<=256); } while (s.pc!=data.head);
    }
    assert(s.ram==memory(a.x,a.y));
    return scalar(s,t-a.t);
}

static U state=1701;
static U draw(void) {
    state^=state<<13;
    state^=state>>7;
    state^=state<<17;
    return state;
}

static unsigned checks;
static void query(Id4JitModule *mod,U t) {
    Id4State a={0};
    mod->fn(&a,t);
    Id4State b=answer(t);
    assert(id4_state_eq(a,b));
    U nr=jit_evaluated_rounds(mod),nc=jit_evaluated_cycles(mod);
    assert(nr<=nc && nc<=t && jit_edge_rounds(mod)<=nr && jit_edge_cycles(mod)<=nc);
    if (nr) {
        U count;
        Point v=position(nc,&count);
        assert(v.t==nc && count==nr);
    }
    ++checks;
}

static void trials(Id4JitModule *mod,U *prefix,unsigned blocks,unsigned transient,U core,unsigned m) {
    for (unsigned i=0;i<=512;i++) query(mod,i);
    query(mod,UINT64_MAX);
    query(mod,1000000000);
    query(mod,1000000000000ULL);
    for (unsigned i=0;i<256;++i) {
        U end=draw(),cut=draw()%(end|1);
        query(mod,end);
        Id4State a={0};
        mod->fn(&a,cut);
        mod->fn(&a,end-cut);
        assert(id4_state_eq(a,answer(end)));
        ++checks;
        unsigned j=i<2 ? i*blocks : draw()%(blocks+1);
        U t=data.setup+(transient?data.first:0)+prefix[j];
        t+=data.lap*(draw()%((UINT64_MAX-1024-t)/data.lap+1));
        for (int k=-1;k<=1;++k) query(mod,t+k);
    }
    for (unsigned i=0;i<128;++i) {
        Id4State a={draw(),(uint16_t)draw(),data.head,(uint8_t)(draw()&15)};
        if (i==0) a.ram&=~core;
        if (i%4==1) a.ram=(a.ram&~core)|(data.initial.ram&core);
        U budget=draw()%65536+1000;
        Id4State b=scalar(a,budget);
        mod->fn(&a,budget);
        assert(id4_state_eq(a,b) && jit_stream_probes(mod)<=m+32);
        ++checks;
    }
    Id4State x=data.initial;
    x.ram&=~core;
    Id4State y=x;
    unsigned length=price(0,0);
    y=scalar(y,length*2+(UINT64_MAX%length));
    mod->fn(&x,UINT64_MAX);
    assert(id4_state_eq(x,y));
    ++checks;
}

int main(void) {
    char code[513];
    assert(scanf("%512s%u%u%d%d%d%d%u%u%"SCNu64,code,&data.head,&data.setup,&data.width,
                 &data.left,&data.step,&data.base,&data.feedback,&data.seed,&data.period)==10);
    unsigned bytes=strlen(code)/2;
    assert(bytes<=256 && data.width>0 && data.width<=32);
    uint8_t image[256]={0};
    for (unsigned i=0;i<bytes;++i) assert(sscanf(code+2*i,"%2hhx",image+i)==1);
    id4_rom_init(&data.rom,image,bytes);
    for (int j=0;j<(data.width+3)/4;++j) assert(scanf("%u",data.lanes+j)==1);
    assert(scanf("%d",&data.terms)==1 && data.terms<=4);
    data.lag=-1;
    for (int j=0;j<data.terms;++j) {
        Term *q=data.observation+j;
        assert(scanf("%u%d%d",&q->mask,&q->mode,&q->delta)==3);
        if (q->mode==1) {
            assert(data.head+2<256 && data.rom.bytes[data.head+2]>>4==11);
            data.lag=data.rom.bytes[data.head+2]&15;
        }
    }
    data.initial=scalar((Id4State){0},data.setup);
    assert(data.initial.pc==data.head && data.initial.ram==memory(data.seed,0));
    Id4JitModule mod;
    assert(jit_compile_exact(&mod,&data.rom));
    const W *plan=dlsym(mod.dl_handle,"id4_component_plan");
    if (!plan) { puts("absent"); jit_free(&mod); return 0; }
    char label[40];
    snprintf(label,sizeof label,"id4_plan_%u",data.head);
    const char *name=dlsym(mod.dl_handle,label);
    assert(name && !strcmp(name,"component"));
    assert(jit_expect_queries(&mod,UINT64_MAX));
    Id4State st={0};
    mod.fn(&st,1000000);
    assert(id4_state_eq(st,scalar((Id4State){0},1000000)));
    assert(jit_stream_kind(&mod)==3 && jit_stream_bytes(&mod));
    U *prefix;
    W *words;
    void (*see)(U **,W **);
    void *v=dlsym(mod.dl_handle,"see");
    memcpy(&see,&v,sizeof see);
    assert(see);
    see(&prefix,&words);
    Flow g; Wiring w; Stream s={0};
    assert(compile_flow(&g,&data.rom,data.head,&w));
    assert(stream_extract(&s,&g,&w,&data.rom,data.head));
    sweep(plan,s.core,prefix,words);
    trials(&mod,prefix,plan[4],plan[1],s.core,plan[3]);
    assert(plan[4]>1 && !s.n_hold);
    U stop=data.setup+(plan[1] ? data.first : 0)+data.lap+prefix[1]+s.limit+3;
    Id4State expected=answer(stop);
    query(&mod,stop);
    ++prefix[1];
    Id4State wrong={0};
    mod.fn(&wrong,stop);
    assert(!id4_state_eq(wrong,expected));
    --prefix[1];
    W saved=words[1];
    words[1]=words[0];
    wrong=(Id4State){0};
    mod.fn(&wrong,stop);
    assert(!id4_state_eq(wrong,expected));
    words[1]=saved;
    query(&mod,stop);
    printf("%u %u %u %u %u %u %"PRIu64" %u\n",plan[0],plan[1],plan[2],plan[3],plan[4],plan[5],data.lap,checks);
    free(data.samples);
    jit_free(&mod);
}
