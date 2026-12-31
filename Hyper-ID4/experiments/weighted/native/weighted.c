#include "weighted.h"

static Id4State keep(Id4State a,Id4State b){
    Id4State v={.ram=a.ram&b.ram,.regs=a.regs&b.regs,.flags=a.flags&b.flags};
    return v;
}
static Id4State combine(Id4State a,Id4State b){
    Id4State v={.ram=a.ram|b.ram,.regs=a.regs|b.regs,.flags=a.flags|b.flags};
    return v;
}
static Id4State without(Id4State a,Id4State b){
    Id4State v={.ram=a.ram&~b.ram,.regs=a.regs&~b.regs,.flags=a.flags&~b.flags};
    return v;
}
static bool equal(Id4State a,Id4State b){
    return a.regs==b.regs&&a.ram==b.ram&&a.flags==b.flags;
}
static bool fits(const WRule *r,Id4State s,unsigned phase){
    return !((s.pc^r->guard.pc)&phase)&&equal(keep(s,r->read),r->guard);
}
static Id4State move(const WRule *r,Id4State s){
    Id4State t=combine(without(s,r->write),r->patch);
    t.pc=(uint8_t)(s.pc+r->patch.pc);
    return t;
}
static void operands(uint8_t byte,Id4State *in,Id4State *out){
    unsigned op=byte>>4,k=byte&15,i=k>>2,j=k&3;
    uint16_t lhs=(uint16_t)(15u<<(4*i)),rhs=(uint16_t)(15u<<(4*j));
    if(op>=1&&op<=8){
        in->regs=lhs;
        if(op<=5)in->regs|=rhs;
        if(op>=3)in->flags=15;
        out->regs=lhs;
        out->flags=15;
    }
    if(op==9)out->regs=15;
    if(op==10){in->regs=rhs;out->regs=lhs;}
    if(op==11){
        in->ram=UINT64_C(15)<<(k*4);
        in->flags=15;
        out->regs=15;
        out->flags=15;
    }
    if(op==12){
        in->regs=15;
        out->ram=UINT64_C(15)<<(k*4);
    }
    if(op==13||op==14)in->flags=15;
}
static bool leaf(const WImage *p,const WRule *r){
    if(r->left!=-1||r->right!=-1||r->rounds!=1||!r->clocks||r->clocks>256)return false;
    Id4State s=r->guard,need={0},written={0};
    for(uint64_t k=1;k<=r->clocks;k++){
        uint8_t byte=p->rom[s.pc];
        Id4State in={0},out={0};
        operands(byte,&in,&out);
        need=combine(need,without(in,written));
        written=combine(written,out);
        s=id4_step(s,byte);
        bool back=!((s.pc^r->guard.pc)&p->phase);
        if(back!=(k==r->clocks))return false;
    }
    return equal(need,r->read)&&equal(written,r->write)&&equal(keep(s,written),r->patch)
        &&(uint8_t)(s.pc-r->guard.pc)==r->patch.pc;
}
static bool join(const WImage *p,size_t i,const WRule *r){
    if(r->left<0||r->right<0||(size_t)r->left>=i||(size_t)r->right>=i)return false;
    const WRule *a=p->nodes+r->left,*b=p->nodes+r->right;
    if(a->rounds!=b->rounds||r->rounds!=a->rounds+b->rounds||r->clocks!=a->clocks+b->clocks)return false;
    if(!fits(a,r->guard,p->phase)||!fits(b,move(a,r->guard),p->phase))return false;
    Id4State need=combine(a->read,without(b->read,a->write));
    Id4State written=combine(a->write,b->write);
    Id4State out=combine(without(a->patch,b->write),b->patch);
    return equal(need,r->read)&&equal(written,r->write)&&equal(out,r->patch)
        &&(uint8_t)(a->patch.pc+b->patch.pc)==r->patch.pc;
}
bool weighted_verify(const WImage *p){
    if(!p||!p->nodes||!p->rom||!p->size||p->size>65536)return false;
    if(p->phase&(p->phase+1u))return false;
    for(size_t k=0;k<256;k++)if(p->rom[k]!=p->rom[k&p->phase])return false;
    for(size_t i=0;i<p->size;i++){
        const WRule *r=p->nodes+i;
        if(r->rounds>(UINT64_C(1)<<40)||r->clocks>(UINT64_C(1)<<48))return false;
        if(!equal(r->guard,keep(r->guard,r->read))||!equal(r->patch,keep(r->patch,r->write)))return false;
        if(r->left<0?!leaf(p,r):!join(p,i,r))return false;
    }
    return true;
}
bool weighted_prefix(const WImage *p,Id4State s,uint64_t left,Id4State *out){
    if(!p||!out||!p->size)return false;
    const WRule *r=p->nodes+(p->size-1);
    if(left>r->clocks||!fits(r,s,p->phase))return false;
    while(left&&r->left>=0&&left<r->clocks){
        const WRule *a=p->nodes+r->left;
        if(left<a->clocks)r=a;
        else{
            s=move(a,s);
            left-=a->clocks;
            r=p->nodes+r->right;
        }
    }
    if(left==r->clocks)s=move(r,s);
    else for(uint64_t t=0;t<left;t++)s=id4_step(s,p->rom[s.pc]);
    *out=s;
    return true;
}
