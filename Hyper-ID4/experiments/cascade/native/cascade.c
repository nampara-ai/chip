#include "cascade.h"
#include <stdlib.h>

typedef struct {
    uint64_t cost,emits,stores;
    uint8_t next,last;
} Block;

typedef struct {
    uint8_t digit;
    CnRow row[CN_VALUES];
    Block powers[CN_LEVELS][CN_VALUES];
} Column;

struct CnPlan {
    CnBoard board;
    uint8_t entry,size,tap[CN_LINKS];
    uint16_t guard;
    Column stage[];
};

static bool bindings(CnPlan *p){
    const CnBoard *b=&p->board;
    if(b->nw>CN_LINKS||b->nl>CN_LINKS||b->publish)return false;
    for(unsigned i=0;i<b->nw;i++)if(b->mask[i]!=255||(b->op[i]>>4)!=12)return false;
    for(unsigned i=0;i<b->nl;i++){
        CnLink w=b->link[i];
        if(w.source||w.target||w.mode<1||w.mode>2||w.field>3||w.digit>15)return false;
        const unsigned max[]={3,15,0,1};
        if(w.index>max[w.field]||w.scale%16||w.bias%16)return false;
        unsigned j=0;
        while(j<b->nw&&w.trigger!=(UINT64_C(1)<<j))j++;
        if(j==b->nw)return false;
        p->tap[i]=b->op[j]&15;
    }
    return true;
}

static bool check_row(const CnPlan *p,const CnImage *im,unsigned j,unsigned x,uint16_t *nstores){
    const CnStage *stage=im->stage+j;
    const CnRow *r=stage->row+x;
    const uint8_t *rom=p->board.bytes;
    if(!r->cost||r->cost>256||r->next>15||r->more>1||r->reg>15||r->flags>15)return false;
    if(r->more&&j+1==im->size)return false;
    uint8_t end=r->more?im->stage[j+1].pc:im->entry;
    for(unsigned old=0;old<256;old++){
        Id4State s={.regs=(uint16_t)(p->guard|(old&15)),.pc=stage->pc,.flags=old>>4};
        s.ram=id4_set_ram(s.ram,stage->digit,x);
        uint16_t stores=0;
        for(unsigned t=0;t<r->cost;t++){
            uint8_t byte=rom[s.pc],op=byte>>4;
            if(t&&s.pc==im->entry)return false;
            if((op==11||op==12)&&(byte&15)!=stage->digit)return false;
            if(op==12)stores++;
            s=id4_step(s,byte);
        }
        if(s.pc!=end||s.regs!=(p->guard|r->reg)||s.flags!=r->flags||id4_get_ram(s,stage->digit)!=r->next)return false;
        if(!old)*nstores=stores;
        else if(*nstores!=stores)return false;
    }
    for(unsigned i=0;i<p->board.nl;i++){
        if(r->counts[i]!=(p->tap[i]==stage->digit?*nstores:0))return false;
    }
    return true;
}

static bool verify(CnPlan *p,const CnImage *im){
    if(!bindings(p)||im->entry!=im->stage[0].pc)return false;
    unsigned bits=0,longest=0;
    for(unsigned j=im->size;j-->0;){
        const CnStage *stage=&im->stage[j];
        if(stage->digit>15||p->board.bytes[stage->pc]!=(0xb0|stage->digit))return false;
        if(bits&(1u<<stage->digit))return false;
        bits|=1u<<stage->digit;
        Column *c=p->stage+j;
        c->digit=stage->digit;
        unsigned worst=0;
        for(unsigned x=0;x<CN_VALUES;x++){
            const CnRow *r=stage->row+x;
            uint16_t stores=0;
            if(!check_row(p,im,j,x,&stores))return false;
            unsigned bound=r->cost+(r->more?longest:0);
            if(bound>worst)worst=bound;
            c->row[x]=*r;
            c->powers[0][x]=(Block){r->cost,r->more,stores,r->next,x};
        }
        if(worst>256)return false;
        longest=worst;
    }
    return true;
}

size_t cn_bytes(const CnPlan *p){
    return p?sizeof *p+p->size*sizeof(Column):0;
}

CnPlan *cn_build(const CnBoard *board,const CnImage *im){
    if(!im||!board||!im->size||im->size>CN_DIGITS)return NULL;
    CnPlan *p=malloc(sizeof *p+im->size*sizeof(Column));
    if(!p)return NULL;
    p->board=*board;
    p->entry=im->entry;
    p->guard=im->regs&0xfff0;
    p->size=im->size;
    if(!verify(p,im)){free(p);return NULL;}
    for(unsigned j=0;j<p->size;j++){
        Column *c=p->stage+j;
        for(unsigned t=1;t<CN_LEVELS;t++){
            for(unsigned x=0;x<CN_VALUES;x++){
                const Block *a=&c->powers[t-1][x],*b=&c->powers[t-1][a->next];
                c->powers[t][x]=(Block){a->cost+b->cost,a->emits+b->emits,a->stores+b->stores,b->next,b->last};
            }
        }
    }
    return p;
}

void cn_free(CnPlan *p){
    free(p);
}

static bool accepts(const CnPlan *p,Id4State s){
    return p&&s.flags<16&&s.pc==p->entry&&(s.regs&0xfff0)==p->guard;
}

static Block visit(const Column *c,uint8_t x,uint64_t n){
    Block v={0,0,0,x,x};
    for(unsigned i=0;n;i++,n>>=1)if(n&1){
        const Block *y=&c->powers[i][v.next];
        v.next=y->next;
        v.last=y->last;
        v.cost+=y->cost;
        v.emits+=y->emits;
        v.stores+=y->stores;
    }
    return v;
}

static void finish(const CnPlan *p,Id4State s,uint64_t n,CnReply *out){
    *out=(CnReply){.rounds=n};
    bool last=n>0;
    uint64_t stores[CN_DIGITS]={0};
    for(unsigned j=0;n&&j<p->size;j++){
        const Column *c=p->stage+j;
        Block v=visit(c,id4_get_ram(s,c->digit),n);
        s.ram=id4_set_ram(s.ram,c->digit,v.next);
        stores[c->digit]=v.stores;
        out->elapsed+=v.cost;
        n=v.emits;
        if(last){
            const CnRow *r=&c->row[v.last];
            if(!r->more){
                s.regs=p->guard|r->reg;
                s.flags=r->flags;
                last=false;
            }
        }
    }
    for(unsigned i=0;i<p->board.nl;i++)out->counts[i]=stores[p->tap[i]];
    out->state=s;
}

bool cn_measure(const CnPlan *p,Id4State s,uint64_t rounds,CnReply *out){
    if(!out||rounds>(UINT64_C(1)<<40)||!accepts(p,s))return false;
    finish(p,s,rounds,out);
    return true;
}

bool cn_run(const CnPlan *p,Id4State s,uint64_t clocks,CnReply *out){
    if(!out||clocks>(UINT64_C(1)<<48)||!accepts(p,s))return false;
    uint64_t n=0,budget=clocks;
    uint8_t digits[CN_DIGITS],trial[CN_DIGITS];
    for(unsigned j=0;j<p->size;j++)digits[j]=id4_get_ram(s,p->stage[j].digit);
    for(unsigned i=CN_LEVELS;i-->0;){
        uint64_t step=UINT64_C(1)<<i;
        if(step>budget)continue;
        uint64_t next=step,used=0;
        unsigned j=0;
        for(;next&&j<p->size&&used<=budget;j++){
            Block v=visit(p->stage+j,digits[j],next);
            trial[j]=v.next;
            next=v.emits;
            used+=v.cost;
        }
        if(used<=budget){
            budget-=used;
            n+=step;
            memcpy(digits,trial,j);
        }
    }
    finish(p,s,n,out);
    if(budget>=256||out->elapsed!=clocks-budget)return false;
    out->partial=(uint16_t)budget;
    for(;budget;budget--){
        uint8_t byte=p->board.bytes[out->state.pc];
        out->state=id4_step(out->state,byte);
        if(out->state.pc==p->entry)return false;
        if((byte>>4)==12)for(unsigned i=0;i<p->board.nl;i++)if(p->tap[i]==(byte&15))out->counts[i]++;
        out->elapsed++;
    }
    return true;
}

typedef struct {
    CnWide cost,emits,stores;
    uint8_t next,last;
} Span;

static CnWide plus(CnWide a,CnWide b){
    uint64_t v=a.lo+b.lo;
    return (CnWide){v,a.hi+b.hi+(v<a.lo)};
}

static Span append(Span a,Span b){
    return (Span){plus(a.cost,b.cost),plus(a.emits,b.emits),plus(a.stores,b.stores),b.next,b.last};
}

static Span visits_wide(const Column *c,uint8_t x,CnWide count){
    Span layer[2][CN_VALUES];
    unsigned level=0;
    for(unsigned i=0;i<CN_VALUES;i++){
        const Block *r=&c->powers[0][i];
        layer[0][i]=(Span){{r->cost,0},{r->emits,0},{r->stores,0},r->next,i};
    }
    Span result={.next=x};
    for(;;){
        if(count.lo&1)result=append(result,layer[level][result.next]);
        count.lo=(count.lo>>1)|(count.hi<<63);
        count.hi>>=1;
        if(!(count.lo|count.hi))return result;
        for(unsigned i=0;i<CN_VALUES;i++){
            Span left=layer[level][i];
            layer[level^1][i]=append(left,layer[level][left.next]);
        }
        level^=1;
    }
}

bool cn_power(const CnPlan *p,Id4State s,unsigned exponent,CnPower *out){
    if(!out||exponent>64||!accepts(p,s))return false;
    CnWide visits=exponent==64?(CnWide){0,1}:(CnWide){UINT64_C(1)<<exponent,0};
    CnWide store[CN_DIGITS]={{0,0}};
    bool last=true;
    *out=(CnPower){0};
    for(unsigned j=0;(visits.hi|visits.lo)&&j<p->size;j++){
        const Column *c=p->stage+j;
        Span v=visits_wide(c,id4_get_ram(s,c->digit),visits);
        out->elapsed=plus(out->elapsed,v.cost);
        visits=v.emits;
        store[c->digit]=v.stores;
        s.ram=id4_set_ram(s.ram,c->digit,v.next);
        if(last){
            const CnRow *r=&c->row[v.last];
            if(!r->more){
                last=false;
                s.regs=p->guard|r->reg;
                s.flags=r->flags;
            }
        }
    }
    for(unsigned i=0;i<p->board.nl;i++)out->counts[i]=store[p->tap[i]];
    out->state=s;
    return true;
}
