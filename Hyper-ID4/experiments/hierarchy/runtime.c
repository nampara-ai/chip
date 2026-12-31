#include "runtime.h"
#include "../events/events.c"

enum { DEFAULT_NODES = 1U<<18, DEFAULT_SLOTS = 8, MAX_SLOTS = 64, MAX_LEVELS = 64 };

typedef struct {
    Ref path, bits[STATE_BITS];
    uint8_t op, pc;
} Observation;

typedef struct {
    Id4Watch words[64];
    size_t count;
    Ref veto[MAX_LEVELS];
    unsigned depth;
    bool stopped, valid;
    uint64_t last, demand;
} Binding;

struct Id4Runtime {
    Id4Rom rom;
    Id4Options options;
    Id4Stats stats;
    Builder graph;
    Id4Events *core;
    Binding *slots;
    Observation *trace;
    unsigned length, allocated;
    uint64_t next_core_cost;
    bool stopped;
};

static uint64_t plus(uint64_t a, uint64_t b) {
    return UINT64_MAX-a < b ? UINT64_MAX : a+b;
}

static uint64_t times(uint64_t a, uint64_t b) {
    return b && a > UINT64_MAX/b ? UINT64_MAX : a*b;
}

static bool covers(const Id4Watch *a, const Id4Watch *b) {
    return !(a->op_mask & (~b->op_mask | (a->op_value^b->op_value))) &&
           !(a->mask.pc & (~b->mask.pc | (a->value.pc^b->value.pc))) &&
           !(a->mask.regs & (~b->mask.regs | (a->value.regs^b->value.regs))) &&
           !(a->mask.flags & (~b->mask.flags | (a->value.flags^b->value.flags))) &&
           !(a->mask.ram & (~b->mask.ram | (a->value.ram^b->value.ram)));
}

static bool subset(const Id4Watch *a, size_t n, const Id4Watch *b, size_t m) {
    for (size_t i = 0; i < n; ++i) {
        size_t j = 0;
        while (j < m && !covers(&b[j],&a[i])) ++j;
        if (j == m) return false;
    }
    return true;
}

static Binding *lookup(Id4Runtime *r, const Id4Watch *w, size_t n) {
    Binding *replace = r->slots;
    for (unsigned i = 0; i < r->options.slots; ++i) {
        Binding *s = r->slots+i;
        if (!s->valid) {
            replace = s;
            break;
        }
        if (s->last < replace->last) replace = s;
        if (subset(w,n,s->words,s->count) && subset(s->words,s->count,w,n)) {
            s->last = r->stats.queries;
            ++r->stats.cache_hits;
            return s;
        }
    }
    if (replace->valid) ++r->stats.evictions;
    *replace = (Binding){.count=n,.last=r->stats.queries,.valid=true};
    if (n) memcpy(replace->words,w,n*sizeof *w);
    return replace;
}

static void destroy_graph(Id4Runtime *r) {
    free(r->graph.nodes);
    free(r->graph.unique);
    free(r->graph.memo);
    free(r->graph.subst);
    free(r->trace);
    free(r->core);
    r->core = NULL;
    r->trace = NULL;
    r->length = r->allocated = 0;
    r->graph = (Builder){0};
    r->stats.bytes = sizeof *r + r->options.slots*sizeof(Binding);
}

Id4Runtime *id4_runtime_new(const Id4Rom *rom, Id4Options o) {
    if (!rom || o.nodes > (1U<<22) || o.slots > MAX_SLOTS || (unsigned)o.policy > ID4_COMPOSE)
        return NULL;
    if (!o.nodes) o.nodes = DEFAULT_NODES;
    if (!o.slots) o.slots = DEFAULT_SLOTS;
    Id4Runtime *r = calloc(1,sizeof *r);
    if (!r) return NULL;
    r->slots = calloc(o.slots,sizeof(Binding));
    if (!r->slots) {
        free(r);
        return NULL;
    }
    r->rom = *rom;
    r->options = o;
    r->stats.bytes = sizeof *r + o.slots*sizeof(Binding);
    return r;
}

void id4_runtime_free(Id4Runtime *r) {
    if (r) {
        destroy_graph(r);
        free(r->slots);
        free(r);
    }
}

Id4Stats id4_stats(const Id4Runtime *r) {
    if (!r) return (Id4Stats){0};
    Id4Stats info = r->stats;
    info.nodes = r->graph.used;
    if (r->core) info.levels = r->core->info.levels;
    return info;
}

static bool record(Id4Runtime *r, unsigned op, unsigned pc, const Lane *lane, Ref path) {
    if (r->length == r->allocated) {
        unsigned cap = r->allocated ? 2*r->allocated : 32;
        Observation *v = realloc(r->trace,cap*sizeof *v);
        if (!v) return false;
        r->stats.bytes += (cap-r->allocated)*sizeof *v;
        r->allocated = cap;
        r->trace = v;
    }
    Observation *e = r->trace+r->length++;
    e->op = op;
    e->pc = pc;
    e->path = path;
    memcpy(e->bits,lane->bits,sizeof e->bits);
    return true;
}

static bool capture(Id4Runtime *r, Lane (*pending)[256]) {
    Builder *b = &r->graph;
    Id4Events *p = r->core;
    unsigned head = p->info.head;
    Lane *start = &pending[0][head];
    start->active = 1;
    for (unsigned i = 0; i < STATE_BITS; ++i) {
        if (i >= REG_BASE && i < FLAG_BASE && ((p->guard>>(i-REG_BASE))&1))
            start->bits[i] = (p->expected>>(i-REG_BASE))&1;
        else start->bits[i] = node(b,i,0,1);
    }
    Summary *s = p->levels;
    Ref returned = 0;
    unsigned work = 0;
    for (unsigned t = 1; t <= 256 && !b->failed; ++t) {
        bool more = false;
        for (unsigned pc = 0; pc < 256 && !b->failed; ++pc) {
            Lane *from = &pending[(t-1)&1][pc];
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
                if (!record(r,op,dest,from,path)) return false;
                if (dest == head) {
                    merge_bits(b,s->state,from->bits,path,returned);
                    for (unsigned j = 0; j < 9; ++j)
                        s->price[j] = choose(b,path,(t>>j)&1,s->price[j]);
                    returned = either(b,returned,path);
                } else {
                    Lane *to = &pending[t&1][dest];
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
    s->veto = choose(b,returned,0,1);
    for (unsigned i = 0; i < 16; ++i) if ((p->guard>>i)&1) {
        Ref out = s->state[REG_BASE+i];
        if ((p->expected>>i)&1) out = choose(b,out,0,1);
        s->veto = either(b,s->veto,out);
    }
    return !b->failed && s->veto != 1;
}

static void annotate(Builder *b, Summary *s) {
    for (unsigned j = 0; j < 64; ++j) {
        if (s->price[j] == 1) s->fixed |= UINT64_C(1)<<j;
        if (s->price[j] > 1) s->variable |= UINT64_C(1)<<j;
    }
    for (unsigned j = 0; j < STATE_BITS; ++j) {
        Node v = b->nodes[s->state[j]];
        if (v.bit == j && !v.lo && v.hi == 1) continue;
        if (j < REG_BASE) s->ram |= UINT64_C(1)<<j;
        else s->meta |= 1U<<(j-REG_BASE);
    }
}

static uint64_t estimated_cost(uint64_t spent) {
    return plus(2048,times(24,spent));
}

static bool prepare(Id4Runtime *r) {
    ++r->stats.builds;
    unsigned cap = r->options.nodes;
    unsigned slots = 2;
    while (slots < cap) slots *= 2;
    Builder *b = &r->graph;
    *b = (Builder){.capacity=cap,.used=2,.mask=slots-1,.fuel=128ULL*cap};
    b->nodes = calloc(cap,sizeof(Node));
    b->unique = calloc(2*slots,sizeof(Ref));
    b->memo = calloc(slots,sizeof(Memo));
    b->subst = malloc(cap*sizeof(Ref));
    r->core = calloc(1,sizeof(Id4Events));
    Lane (*pending)[256] = calloc(2,sizeof *pending);
    bool ok = false;
    if (b->nodes && b->unique && b->memo && b->subst && r->core && pending) {
        r->stats.bytes += cap*(sizeof(Node)+sizeof(Ref))+slots*(sizeof(Memo)+2*sizeof(Ref))+sizeof(Id4Events);
        b->nodes[0].bit = b->nodes[1].bit = STATE_BITS;
        r->core->rom = r->rom;
        r->core->nodes = b->nodes;
        select_head(r->core);
        uint64_t before = b->fuel;
        ok = capture(r,pending);
        r->next_core_cost = estimated_cost(before-b->fuel);
    }
    free(pending);
    if (!ok) {
        destroy_graph(r);
        r->stopped = true;
        ++r->stats.failures;
        return false;
    }
    annotate(b,r->core->levels);
    r->core->info.levels = 1;
    ++r->stats.powers;
    return true;
}

static void roots(Id4Runtime *r, Ref *map, bool mark) {
    for (unsigned i = 0; i < r->core->info.levels; ++i)
        remap(r->core->levels+i,map,mark);
    for (unsigned i = 0; i < r->length; ++i) {
        Observation *e = r->trace+i;
        if (mark) map[e->path] = 1;
        else e->path = map[e->path];
        for (unsigned j = 0; j < STATE_BITS; ++j) {
            if (mark) map[e->bits[j]] = 1;
            else e->bits[j] = map[e->bits[j]];
        }
    }
    for (unsigned i = 0; i < r->options.slots; ++i) {
        Binding *s = r->slots+i;
        for (unsigned j = 0; j < s->depth; ++j) {
            if (mark) map[s->veto[j]] = 1;
            else s->veto[j] = map[s->veto[j]];
        }
    }
}

static void recycle(Id4Runtime *r) {
    Builder *b = &r->graph;
    Ref *map = b->subst;
    memset(map,0,b->used*sizeof *map);
    roots(r,map,true);
    for (unsigned i = b->used; i > 2; ) {
        if (!map[--i]) continue;
        map[b->nodes[i].lo] = 1;
        map[b->nodes[i].hi] = 1;
    }
    map[0] = 0;
    map[1] = 1;
    memset(b->unique,0,2*(b->mask+1)*sizeof(Ref));
    memset(b->memo,0,(b->mask+1)*sizeof(Memo));
    unsigned old = b->used;
    b->used = 2;
    b->failed = false;
    for (unsigned i = 2; i < old; ++i) if (map[i]) {
        Node n = b->nodes[i];
        map[i] = node(b,n.bit,map[n.lo],map[n.hi]);
    }
    roots(r,map,false);
}

void id4_runtime_trim(Id4Runtime *r) {
    if (!r || !r->graph.memo) return;
    Builder *b = &r->graph;
    recycle(r);
    free(b->unique);
    free(b->memo);
    free(b->subst);
    b->unique = NULL;
    b->memo = NULL;
    b->subst = NULL;
    r->stats.bytes -= (b->mask+1)*(sizeof(Memo)+2*sizeof(Ref))+b->capacity*sizeof(Ref);
    Node *small = realloc(b->nodes,b->used*sizeof(Node));
    if (small) {
        r->stats.bytes -= (b->capacity-b->used)*sizeof(Node);
        b->capacity = b->used;
        r->core->nodes = b->nodes = small;
    }
}

static bool resume_builder(Id4Runtime *r) {
    Builder *b = &r->graph;
    if (b->memo) return true;
    unsigned cap = r->options.nodes, slots = b->mask+1;
    Ref *unique = calloc(2*slots,sizeof(Ref));
    Memo *memo = calloc(slots,sizeof(Memo));
    Ref *subst = malloc(cap*sizeof(Ref));
    Node *nodes = NULL;
    if (unique && memo && subst) nodes = realloc(b->nodes,cap*sizeof(Node));
    if (!nodes) {
        free(unique);
        free(memo);
        free(subst);
        ++r->stats.failures;
        return false;
    }
    r->stats.bytes += (cap-b->capacity)*sizeof(Node)+cap*sizeof(Ref)+slots*(sizeof(Memo)+2*sizeof(Ref));
    r->core->nodes = b->nodes = nodes;
    b->unique = unique;
    b->memo = memo;
    b->subst = subst;
    b->capacity = cap;
    b->fuel = 128ULL*cap;
    recycle(r);
    return true;
}

static bool extend_core(Id4Runtime *r) {
    Builder *b = &r->graph;
    Id4Events *p = r->core;
    unsigned n = p->info.levels;
    if (n == MAX_LEVELS || r->stopped) return false;
    Summary *dst = p->levels+n;
    uint64_t before = b->fuel;
    twice(b,dst-1,dst);
    r->next_core_cost = estimated_cost(before-b->fuel);
    if (b->failed || dst->veto == 1) {
        if (b->failed) ++r->stats.failures;
        r->stopped = true;
        return false;
    }
    annotate(b,dst);
    ++p->info.levels;
    ++r->stats.powers;
    return true;
}

static Ref base_veto(Id4Runtime *r) {
    Builder *b = &r->graph;
    Id4Events *p = r->core;
    Ref veto = p->levels[0].veto;
    ++r->stats.bindings;
    for (unsigned i = 0; i < r->length && veto != 1 && !b->failed; ++i) {
        Observation *e = r->trace+i;
        Ref match = watch_step(b,p,e->op,e->pc,e->bits);
        veto = either(b,veto,both(b,e->path,match));
    }
    return veto;
}

static void specialize(Id4Runtime *r, Binding *s, uint64_t limit, uint64_t credit) {
    Builder *b = &r->graph;
    Id4Events *p = r->core;
    unsigned goal = 64U-__builtin_clzll(limit);
    if (s->stopped || s->depth >= goal || (r->stopped && s->depth == p->info.levels)) return;
    if (!resume_builder(r)) return;
    bool automatic = r->options.policy == ID4_AUTO;
    if (b->used > b->capacity/2) recycle(r);
    while (s->depth < goal) {
        unsigned k = s->depth;
        if (k == p->info.levels) {
            if (automatic && r->next_core_cost > credit) break;
            uint64_t before = b->fuel;
            if (!extend_core(r)) break;
            uint64_t cost = estimated_cost(before-b->fuel);
            credit = credit > cost ? credit-cost : 0;
        }
        uint64_t before = b->fuel;
        Ref veto;
        if (!k) veto = base_veto(r);
        else if (s->veto[k-1] == p->levels[k-1].veto) veto = p->levels[k].veto;
        else {
            memset(b->subst,0,b->used*sizeof(Ref));
            Ref prev = s->veto[k-1];
            Ref second = substitute(b,prev,p->levels+k-1);
            veto = either(b,p->levels[k].veto,either(b,prev,second));
        }
        if (b->failed || veto == 1) {
            s->stopped = true;
            if (b->failed) ++r->stats.failures;
            break;
        }
        s->veto[s->depth++] = veto;
        ++r->stats.certificates;
        uint64_t cost = estimated_cost(before-b->fuel);
        credit = credit > cost ? credit-cost : 0;
        if (b->used > b->capacity/2) recycle(r);
        if (automatic && !credit) break;
    }
    if (b->failed) recycle(r);
}

static Id4Run evaluate(Id4Runtime *r, const Binding *s, Id4State state, uint64_t limit, uint64_t actions) {
    Id4Events *p = r->core;
    Ref saved[MAX_LEVELS];
    unsigned levels = p->info.levels;
    for (unsigned i = 0; i < s->depth; ++i) {
        saved[i] = p->levels[i].veto;
        p->levels[i].veto = s->veto[i];
    }
    p->info.levels = s->depth;
    Id4Run out = id4_until_bounded(p,state,limit,actions);
    for (unsigned i = 0; i < s->depth; ++i) p->levels[i].veto = saved[i];
    p->info.levels = levels;
    return out;
}

static Id4Run direct(const Id4Rom *rom, const Id4Watch *w, size_t count, Id4State state, uint64_t limit) {
    Id4Run out = {.state=state};
    while (out.elapsed < limit) {
        uint8_t op = rom->bytes[out.state.pc];
        out.state = id4_step(out.state,op);
        ++out.elapsed;
        for (size_t i = 0; i < count; ++i) {
            Id4State x = out.state, v = w[i].value, mask = w[i].mask;
            if (!((op^w[i].op_value)&w[i].op_mask) && !((x.pc^v.pc)&mask.pc) &&
                !((x.ram^v.ram)&mask.ram) && !((x.regs^v.regs)&mask.regs) &&
                !((x.flags^v.flags)&mask.flags)) out.hits |= UINT64_C(1)<<i;
        }
        if (out.hits) break;
    }
    out.scalar = out.elapsed;
    return out;
}

static bool profitable(const Id4Runtime *r, const Binding *s) {
    if (!s->depth) return false;
    const Summary *t = r->core->levels+s->depth-1;
    uint64_t outputs = __builtin_popcountll(t->ram)+__builtin_popcount(t->meta)+__builtin_popcountll(t->variable);
    uint64_t min_price = UINT64_C(1)<<(s->depth-1);
    if (t->fixed > min_price) min_price = t->fixed;
    return min_price >= 8*(outputs+1);
}

bool id4_query(Id4Runtime *r, const Id4Watch *watch, size_t count, Id4State state,
               uint64_t limit, uint64_t actions, uint64_t uses, Id4Run *result) {
    if (!r || !result || !uses || state.flags >= 16 || count > 64 || (count && !watch)) return false;
    for (size_t i = 0; i < count; ++i) if (watch[i].mask.flags >= 16) return false;
    ++r->stats.queries;
    Id4Run answer = {.state=state};
    Binding *s = NULL;
    uint64_t allowance = actions < limit ? actions : limit;
    if (!allowance) goto done;
    if (r->options.policy == ID4_STEP || r->options.nodes < 2 || (!r->core && r->stopped))
        goto scalar;
    s = lookup(r,watch,count);
    bool automatic = r->options.policy == ID4_AUTO;
    uint64_t demand = plus(s->demand,times(uses,limit));
    if (automatic && !s->depth) {
        uint64_t threshold = r->core ? 65536 : UINT64_C(1)<<21;
        if (s->stopped || demand < threshold) goto scalar;
        uint64_t probe = actions/4;
        if (probe > 4096) probe = 4096;
        if (probe > limit) probe = limit;
        answer = direct(&r->rom,watch,count,state,probe);
        if (answer.hits || answer.elapsed == limit) goto done;
    }
    if (!r->core) {
        if (!prepare(r)) goto scalar;
    } else r->graph.fuel = 128ULL*r->graph.capacity;
    r->core->count = count;
    if (count) memcpy(r->core->watch,watch,count*sizeof *watch);
    specialize(r,s,limit-answer.elapsed,demand);
    if (!s->depth || (automatic && !profitable(r,s))) goto scalar;
    {
        Id4Run rest = evaluate(r,s,answer.state,limit-answer.elapsed,actions-answer.scalar);
        rest.elapsed += answer.elapsed;
        rest.scalar += answer.scalar;
        answer = rest;
    }
    goto done;
scalar:
    {
        Id4Run rest = direct(&r->rom,watch,count,answer.state,allowance-answer.scalar);
        rest.elapsed += answer.elapsed;
        rest.scalar += answer.scalar;
        answer = rest;
    }
done:
    if (s) s->demand = plus(s->demand,answer.elapsed);
    if (answer.blocks) ++r->stats.compiled_calls;
    else ++r->stats.stepped_calls;
    *result = answer;
    return true;
}
