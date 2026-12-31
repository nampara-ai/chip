#include "events.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-function"
#include "../../layer4/packed_loop.h"
#pragma GCC diagnostic pop

typedef uint32_t Ref;

typedef struct {
    Ref lo, hi;
    unsigned bit;
} Node;

typedef struct {
    Ref test, yes, no, out;
} Memo;

typedef struct {
    Node *nodes;
    Memo *memo;
    Ref *unique, *subst;
    unsigned capacity, used, mask;
    uint64_t fuel;
    bool failed;
} Builder;

typedef struct {
    Ref state[STATE_BITS], price[64], veto;
    uint64_t fixed, variable, ram;
    uint32_t meta;
} Summary;

struct Id4Events {
    Id4Rom rom;
    Id4Watch watch[64];
    size_t count;
    Id4EventInfo info;
    uint16_t guard, expected;
    Node *nodes;
    Summary levels[64];
};

static unsigned hash3(unsigned x, unsigned y, unsigned z) {
    uint32_t v = x*0x9e3779b1U + y*0x85ebca77U + z*0xc2b2ae3dU;
    return v ^ (v>>16);
}

static Ref node(Builder *b, unsigned bit, Ref lo, Ref hi) {
    if (lo == hi) return lo;
    unsigned mask = b->mask*2+1;
    unsigned pos = hash3(bit,lo,hi) & mask;
    while (b->unique[pos]) {
        Ref i = b->unique[pos];
        Node n = b->nodes[i];
        if (n.bit == bit && n.lo == lo && n.hi == hi) return i;
        pos = (pos+1)&mask;
    }
    if (b->used == b->capacity) {
        b->failed = true;
        return 0;
    }
    Ref i = b->used++;
    b->nodes[i] = (Node){lo,hi,bit};
    b->unique[pos] = i;
    return i;
}

static Ref choose(Builder *b, Ref test, Ref yes, Ref no) {
    if (!test || yes == no) return no;
    if (test == 1) return yes;
    if (yes == 1 && !no) return test;
    if (!b->fuel || b->failed) {
        b->failed = true;
        return 0;
    }
    --b->fuel;
    Memo *m = &b->memo[hash3(test,yes,no)&b->mask];
    if (m->test == test && m->yes == yes && m->no == no) return m->out;
    Node t = b->nodes[test], y = b->nodes[yes], n = b->nodes[no];
    unsigned bit = t.bit < y.bit ? t.bit : y.bit;
    if (n.bit < bit) bit = n.bit;
    Ref lo = choose(b,t.bit == bit ? t.lo : test,y.bit == bit ? y.lo : yes,n.bit == bit ? n.lo : no);
    Ref hi = choose(b,t.bit == bit ? t.hi : test,y.bit == bit ? y.hi : yes,n.bit == bit ? n.hi : no);
    Ref out = node(b,bit,lo,hi);
    *m = (Memo){test,yes,no,out};
    return out;
}

static Ref either(Builder *b, Ref x, Ref y) {
    return choose(b,x,1,y);
}

static Ref both(Builder *b, Ref x, Ref y) {
    return choose(b,x,y,0);
}

static Ref difference(Builder *b, Ref x, Ref y) {
    if (x == y) return 0;
    return choose(b,x,choose(b,y,0,1),y);
}

static Ref substitute(Builder *b, Ref src, const Summary *s) {
    if (src < 2 || b->failed) return src;
    if (b->subst[src]) return b->subst[src]-1;
    Node n = b->nodes[src];
    Ref lo = substitute(b,n.lo,s);
    Ref hi = substitute(b,n.hi,s);
    Ref out = choose(b,s->state[n.bit],hi,lo);
    b->subst[src] = out+1;
    return out;
}

static void twice(Builder *b, const Summary *s, Summary *out) {
    memset(b->subst,0,b->used*sizeof(Ref));
    out->veto = either(b,s->veto,substitute(b,s->veto,s));
    Ref carry = 0;
    for (unsigned i = 0; i < 64; ++i) {
        Ref x = s->price[i], y = substitute(b,x,s);
        Ref xy = difference(b,x,y);
        out->price[i] = difference(b,xy,carry);
        carry = choose(b,xy,carry,x);
    }
    out->veto = either(b,out->veto,carry);
    for (unsigned i = 0; i < STATE_BITS; ++i) out->state[i] = substitute(b,s->state[i],s);
}

static unsigned field(Id4State s, unsigned bit) {
    if (bit < REG_BASE) return (s.ram>>bit)&1;
    if (bit < FLAG_BASE) return (s.regs>>(bit-REG_BASE))&1;
    return (s.flags>>(bit-FLAG_BASE))&1;
}

static Ref watch_step(Builder *b, const Id4Events *p, unsigned op, unsigned pc, const Ref *bits) {
    Ref hit = 0;
    for (size_t k = 0; k < p->count && hit != 1; ++k) {
        const Id4Watch *w = p->watch+k;
        if (((op^w->op_value)&w->op_mask) || ((pc^w->value.pc)&w->mask.pc)) continue;
        Ref match = 1;
        for (unsigned i = STATE_BITS; i && match; ) {
            --i;
            if (!field(w->mask,i)) continue;
            match = field(w->value,i) ? both(b,bits[i],match) : choose(b,bits[i],0,match);
        }
        hit = either(b,hit,match);
    }
    return hit;
}

static void advance(Builder *b, Ref *bits, uint8_t op) {
    if (op < 16 || op >= 0xd0) return;
    Logic logic;
    Wiring wires;
    logic.next = FIRST_GATE;
    logic.overflow = false;
    for (unsigned i = 0; i < STATE_BITS; ++i) wires.bit[i] = INPUT_BASE+i;
    lower_op(&logic,&wires,op);
    if (logic.overflow) {
        b->failed = true;
        return;
    }
    Ref value[MAX_GATES];
    value[0] = 0;
    value[1] = 1;
    memcpy(value+INPUT_BASE,bits,STATE_BITS*sizeof(Ref));
    for (unsigned i = FIRST_GATE; i < logic.next; ++i) {
        Gate g = logic.g[i];
        Ref x = value[g.a], y = value[g.b];
        value[i] = g.op == '&' ? both(b,x,y) : g.op == '|' ? either(b,x,y) : difference(b,x,y);
    }
    for (unsigned i = 0; i < STATE_BITS; ++i) bits[i] = value[wires.bit[i]];
}

typedef struct {
    Ref bits[STATE_BITS], active;
} Lane;

static void merge_bits(Builder *b, Ref *dst, const Ref *src, Ref predicate, Ref assigned) {
    if (!assigned) memcpy(dst,src,STATE_BITS*sizeof(Ref));
    else for (unsigned i = 0; i < STATE_BITS; ++i)
        dst[i] = choose(b,predicate,src[i],dst[i]);
}

static void traversal(Builder *b, Id4Events *p, Lane (*pending)[256]) {
    unsigned head = p->info.head;
    Lane *start = &pending[0][head];
    start->active = 1;
    for (unsigned i = 0; i < STATE_BITS; ++i) {
        if (i >= REG_BASE && i < FLAG_BASE && ((p->guard>>(i-REG_BASE))&1))
            start->bits[i] = (p->expected>>(i-REG_BASE))&1;
        else start->bits[i] = node(b,i,0,1);
    }
    Ref returned = 0, hit = 0;
    Summary *s = p->levels;
    unsigned work = 0;
    for (unsigned t = 0; t < 256 && !b->failed; ++t) {
        bool more = false;
        for (unsigned pc = 0; pc < 256 && !b->failed; ++pc) {
            Lane *from = &pending[t&1][pc];
            if (!from->active) continue;
            if (++work > 4096) goto finish;
            uint8_t op = p->rom.bytes[pc];
            advance(b,from->bits,op);
            bool split = op >= 0xd0 && op < 0xf0;
            Ref flag = split ? from->bits[FLAG_BASE+(op>>4)-13] : 0;
            for (unsigned k = 0; k <= (unsigned)split; ++k) {
                Ref path = k ? both(b,flag,from->active) : choose(b,flag,0,from->active);
                if (!path) continue;
                uint8_t dest = k ? branch_to(pc,op) : after(pc,op);
                Ref match = watch_step(b,p,op,dest,from->bits);
                hit = either(b,hit,both(b,path,match));
                if (dest == head) {
                    merge_bits(b,s->state,from->bits,path,returned);
                    for (unsigned j = 0; j < 9; ++j)
                        s->price[j] = choose(b,path,((t+1)>>j)&1,s->price[j]);
                    returned = either(b,returned,path);
                } else {
                    Lane *to = &pending[(t+1)&1][dest];
                    merge_bits(b,to->bits,from->bits,path,to->active);
                    to->active = either(b,to->active,path);
                    more = true;
                }
            }
            from->active = 0;
        }
        if (!more) break;
    }
finish:
    s->veto = choose(b,returned,hit,1);
    for (unsigned i = 0; i < 16; ++i) if ((p->guard>>i)&1) {
        Ref out = s->state[REG_BASE+i];
        if ((p->expected>>i)&1) out = choose(b,out,0,1);
        s->veto = either(b,s->veto,out);
    }
}

static void select_head(Id4Events *p) {
    LoopGraph g = loop_graph(&p->rom);
    bool seen[256] = {0};
    Id4State reset = id4_state_zero();
    while (!seen[reset.pc]) {
        seen[reset.pc] = true;
        reset = id4_step_rom(reset,&p->rom);
    }
    unsigned head = reset.pc;
    Id4State s = id4_state_zero();
    while (g.group[s.pc] != g.group[head]) s = id4_step_rom(s,&p->rom);
    p->info.head = s.pc;
    Region r = {0};
    for (unsigned i = 0; i < 256; ++i)
        if (g.group[i] == g.group[head]) r.written |= writes(p->rom.bytes[i]);
    entry_constants(&r,&p->rom,s.pc);
    for (unsigned i = 0; i < 4; ++i) if (r.entry.guard[i] >= 0) {
        p->guard |= 15U<<(4*i);
        p->expected |= (unsigned)r.entry.guard[i]<<(4*i);
    }
}

static void remap(Summary *s, Ref *map, bool mark) {
    for (unsigned i = 0; i < STATE_BITS; ++i) {
        if (mark) map[s->state[i]] = 1;
        else s->state[i] = map[s->state[i]];
    }
    for (unsigned i = 0; i < 64; ++i) {
        if (mark) map[s->price[i]] = 1;
        else s->price[i] = map[s->price[i]];
    }
    if (mark) map[s->veto] = 1;
    else s->veto = map[s->veto];
}

static unsigned collect(Builder *b, Id4Events *p) {
    Ref *map = b->subst;
    memset(map,0,b->used*sizeof *map);
    for (unsigned i = 0; i < p->info.levels; ++i) remap(p->levels+i,map,true);
    for (unsigned i = b->used; i > 2; ) {
        if (!map[--i]) continue;
        map[b->nodes[i].lo] = map[b->nodes[i].hi] = 1;
    }
    map[0] = 0;
    map[1] = 1;
    unsigned n = 2;
    for (unsigned i = 2; i < b->used; ++i) if (map[i]) {
        Node v = b->nodes[i];
        b->nodes[n] = (Node){map[v.lo],map[v.hi],v.bit};
        map[i] = n++;
    }
    for (unsigned i = 0; i < p->info.levels; ++i) remap(p->levels+i,map,false);
    b->used = n;
    return n;
}

static void reclaim(Builder *b, Id4Events *p) {
    unsigned n = collect(b,p);
    memset(b->unique,0,2*(b->mask+1)*sizeof(Ref));
    memset(b->memo,0,(b->mask+1)*sizeof(Memo));
    unsigned mask = b->mask*2+1;
    for (unsigned i = 2; i < n; ++i) {
        Node v = b->nodes[i];
        unsigned pos = hash3(v.bit,v.lo,v.hi)&mask;
        while (b->unique[pos]) pos = (pos+1)&mask;
        b->unique[pos] = i;
    }
}

static void compact(Builder *b, Id4Events *p) {
    unsigned n = collect(b,p);
    p->info.nodes = n;
    Node *small = realloc(b->nodes,n*sizeof(Node));
    p->nodes = small ? small : b->nodes;
    p->info.bytes += (small ? n : b->capacity)*sizeof(Node);
    b->nodes = NULL;
    for (unsigned i = 0; i < p->info.levels; ++i) {
        Summary *s = p->levels+i;
        for (unsigned j = 0; j < 64; ++j) {
            if (s->price[j] == 1) s->fixed |= UINT64_C(1)<<j;
            if (s->price[j] > 1) s->variable |= UINT64_C(1)<<j;
        }
        for (unsigned j = 0; j < STATE_BITS; ++j) {
            Node v = p->nodes[s->state[j]];
            if (v.bit == j && !v.lo && v.hi == 1) continue;
            if (j < REG_BASE) s->ram |= UINT64_C(1)<<j;
            else s->meta |= 1U<<(j-REG_BASE);
        }
    }
}

Id4Events *id4_events_new(const Id4Rom *rom, const Id4Watch *watch, size_t count, unsigned nodes) {
    if (!rom || count > 64 || (count && !watch) || nodes > (1U<<22)) return NULL;
    for (size_t i = 0; i < count; ++i) if (watch[i].mask.flags > 15) return NULL;
    Id4Events *p = calloc(1,sizeof *p);
    if (!p) return NULL;
    p->rom = *rom;
    p->count = count;
    if (count) memcpy(p->watch,watch,count*sizeof *watch);
    p->info.bytes = sizeof *p;
    select_head(p);
    if (!nodes) nodes = 1U<<18;
    if (nodes < 2) return p;
    unsigned slots = 2;
    while (slots < nodes) slots *= 2;
    Builder b = {.capacity=nodes, .used=2, .mask=slots-1, .fuel=128ULL*nodes};
    b.nodes = calloc(nodes,sizeof(Node));
    b.unique = calloc(2*slots,sizeof(Ref));
    b.memo = calloc(slots,sizeof(Memo));
    b.subst = malloc(nodes*sizeof(Ref));
    Lane (*pending)[256] = calloc(2,sizeof *pending);
    if (b.nodes && b.unique && b.memo && b.subst && pending) {
        b.nodes[0].bit = b.nodes[1].bit = STATE_BITS;
        traversal(&b,p,pending);
        for (unsigned i = 0; i < 64; ++i) {
            if (i) twice(&b,p->levels+i-1,p->levels+i);
            if (b.failed || p->levels[i].veto == 1) break;
            ++p->info.levels;
            if (b.used > b.capacity/2 && i < 63) reclaim(&b,p);
        }
        if (p->info.levels) compact(&b,p);
    }
    free(pending);
    free(b.unique);
    free(b.subst);
    free(b.memo);
    free(b.nodes);
    return p;
}

Id4EventInfo id4_events_info(const Id4Events *p) {
    return p ? p->info : (Id4EventInfo){0};
}

void id4_events_free(Id4Events *p) {
    if (p) free(p->nodes);
    free(p);
}

static unsigned read_bit(const Node *nodes, Ref x, Id4State s) {
    while (x > 1) {
        Node n = nodes[x];
        x = field(s,n.bit) ? n.hi : n.lo;
    }
    return x;
}

static Id4State jump(const Node *nodes, const Summary *power, Id4State s) {
    Id4State out = {.ram=s.ram&~power->ram,.pc=s.pc};
    uint32_t meta = (s.regs|((uint32_t)s.flags<<16))&~power->meta;
    for (uint64_t mask = power->ram; mask; mask &= mask-1) {
        unsigned i = __builtin_ctzll(mask);
        out.ram |= (uint64_t)read_bit(nodes,power->state[i],s)<<i;
    }
    for (uint32_t mask = power->meta; mask; mask &= mask-1) {
        unsigned i = __builtin_ctz(mask);
        meta |= read_bit(nodes,power->state[REG_BASE+i],s)<<i;
    }
    out.regs = (uint16_t)meta;
    out.flags = meta>>16;
    return out;
}

static uint64_t matches(const Id4Events *p, Id4State s, uint8_t op) {
    uint64_t hit = 0;
    for (size_t k = 0; k < p->count; ++k) {
        const Id4Watch *w = p->watch+k;
        if (!((op^w->op_value)&w->op_mask) &&
            !((s.pc^w->value.pc)&w->mask.pc) &&
            !((s.flags^w->value.flags)&w->mask.flags) &&
            !((s.regs^w->value.regs)&w->mask.regs) &&
            !((s.ram^w->value.ram)&w->mask.ram)) hit |= UINT64_C(1)<<k;
    }
    return hit;
}

Id4Run id4_until_bounded(const Id4Events *p, Id4State start, uint64_t limit, uint64_t max_actions) {
    Id4Run r = {.state=start};
    while (r.elapsed < limit && max_actions) {
        if (r.state.pc == p->info.head && r.state.flags < 16 &&
            (r.state.regs&p->guard) == p->expected) {
            unsigned next = p->info.levels;
            while (next && r.elapsed < limit) {
                unsigned level = --next;
                uint64_t left = limit-r.elapsed;
                if ((UINT64_C(1)<<level) > left) continue;
                const Summary *power = p->levels+level;
                if (read_bit(p->nodes,power->veto,r.state)) continue;
                uint64_t cost = power->fixed;
                if (cost > left) continue;
                for (uint64_t mask = power->variable; mask; mask &= mask-1) {
                    unsigned j = __builtin_ctzll(mask);
                    cost |= (uint64_t)read_bit(p->nodes,power->price[j],r.state)<<j;
                }
                if (!cost || cost > left) continue;
                r.state = jump(p->nodes,power,r.state);
                r.certified += cost;
                r.elapsed += cost;
                ++r.blocks;
                if (!--max_actions) return r;
                if (level+1 == p->info.levels) ++next;
            }
        }
        if (r.elapsed == limit) break;
        uint8_t op = p->rom.bytes[r.state.pc];
        r.state = id4_step(r.state,op);
        ++r.elapsed;
        ++r.scalar;
        --max_actions;
        r.hits = matches(p,r.state,op);
        if (r.hits) break;
    }
    return r;
}

Id4Run id4_until(const Id4Events *p, Id4State start, uint64_t limit) {
    return id4_until_bounded(p,start,limit,UINT64_MAX);
}
