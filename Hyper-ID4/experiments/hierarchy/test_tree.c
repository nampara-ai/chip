#include "tree.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d: %s\n",__LINE__,#x); exit(1); } } while (0)

static const uint8_t program[] = {0x91,0xac,0xb0,0x13,0xc0,0xe2,0xfc,0xc1,0xfa};
static const Id4Watch pulse[] = {
    {.op_mask=255,.op_value=0xc0,.mask.ram=1,.value.ram=1},
    {.op_mask=255,.op_value=0xc1},
    {.op_mask=255,.op_value=0xc1,.mask.ram=0x300,.value.ram=0x100},
    {.op_mask=255,.op_value=0xc0,.mask.ram=7,.value.ram=3}
};

static uint64_t seed = 0x9873411;
static uint64_t draw(void) {
    return id4_mix64(++seed);
}

static Id4Runtime *runtime(const uint8_t *bytes, size_t length, Id4Policy policy) {
    Id4Rom rom;
    id4_rom_init(&rom,bytes,length);
    Id4Runtime *rt = id4_runtime_new(&rom,(Id4Options){.policy=policy});
    CHECK(rt);
    return rt;
}

static void compare(const Id4Port *a, const Id4Port *b, size_t count) {
    for (size_t i = 0; i < count; ++i) {
        CHECK(a[i].hits == b[i].hits);
        CHECK(id4_state_eq(a[i].state,b[i].state));
    }
}

static void invalid_and_edges(void) {
    Id4Runtime *rt = runtime(program,sizeof program,ID4_STEP);
    Id4Watch watches[64] = {0};
    Id4Unit leaf = {.runtime=rt,.watch=watches,.count=64};
    Id4Link links[] = {{0,0,UINT64_MAX,5,-128},{0,0,UINT64_MAX,5,-1},{0,0,1,5,2}};
    Id4Unit root = {.arity=1,.children=&leaf,.links=links,.routes=3,.forward=UINT64_C(1)<<63};
    Id4Port p = {.hits=5};
    Id4TreeRun out = {.elapsed=33};
    CHECK(!id4_tree_until(NULL,&p,1,1,1,&out));
    CHECK(!id4_tree_until(&root,NULL,1,1,1,&out));
    CHECK(!id4_tree_until(&root,&p,1,1,1,NULL));
    CHECK(!id4_tree_until(&root,&p,1,1,0,&out));
    CHECK(!id4_tree_until(&root,&p,0,1,1,&out));
    CHECK(!id4_tree_until(&root,&p,2,1,1,&out));
    CHECK(!id4_tree_until(&root,&p,SIZE_MAX,1,1,&out));
    root.children = &root;
    CHECK(!id4_tree_until(&root,&p,1,1,1,&out));
    root.children = &leaf;
    links[0].target = 1;
    CHECK(!id4_tree_until(&root,&p,1,1,1,&out));
    links[0].target = 0;
    watches[63].mask.flags = 16;
    CHECK(!id4_tree_until(&root,&p,1,1,1,&out));
    watches[63].mask.flags = 0;
    p.state.flags = 17;
    CHECK(!id4_tree_until(&root,&p,1,1,1,&out));
    p.state.flags = 0;
    CHECK(out.elapsed == 33 && p.hits == 5 && id4_state_eq(p.state,id4_state_zero()));
    CHECK(id4_tree_until(&root,&p,1,0,1,&out));
    CHECK(!out.elapsed && !out.routes && !out.queries && !p.hits && id4_state_eq(p.state,id4_state_zero()));
    CHECK(id4_tree_until(&root,&p,1,1,1,&out));
    CHECK(p.hits == root.forward && out.routes == 3 && out.signals == 1 && out.elapsed == 1);
    CHECK(p.state.pc == 1 && p.state.regs == 1 && p.state.ram == 0x100000);
    CHECK(id4_tree_until(&leaf,&p,1,UINT64_MAX,3,&out));
    CHECK(out.elapsed == 1 && p.hits == UINT64_MAX && !out.routes && !out.windows);
    id4_runtime_free(rt);
}

enum { LEAVES = 8 };

static void add(Id4Port *ports, unsigned actor, unsigned digit, int delta) {
    uint64_t *x = &ports[actor].state.ram;
    unsigned shift = 4*digit;
    uint64_t field = (((*x>>shift)&15)+delta)&15;
    *x = (*x&~(UINT64_C(15)<<shift)) | (field<<shift);
}

static Id4TreeRun reference(Id4Port *ports, uint64_t limit) {
    Id4TreeRun r = {0};
    for (unsigned i = 0; i < LEAVES; ++i) ports[i].hits = 0;
    while (r.elapsed < limit && !r.signals) {
        ++r.elapsed;
        for (unsigned i = 0; i < LEAVES; ++i) {
            Id4State *s = &ports[i].state;
            uint8_t op = s->pc < sizeof program ? program[s->pc] : 0;
            *s = id4_step(*s,op);
            if (op == 0xc1) ports[i].hits = 2 + 4*((s->ram&0x300) == 0x100);
            else if (op == 0xc0) ports[i].hits = (s->ram&1) + 8*((s->ram&7) == 3);
            else ports[i].hits = 0;
        }
        for (unsigned i = 0; i < LEAVES; i += 2) {
            if (ports[i].hits&1) {
                add(ports,i+1,0,3);
                add(ports,i,2,1);
                r.routes += 2;
            }
            if (ports[i+1].hits&1) {
                add(ports,i,0,-1);
                add(ports,i,2,2);
                r.routes += 2;
            }
        }
        for (unsigned i = 0; i < LEAVES; i += 4) {
            if (ports[i].hits&8) { add(ports,i+2,1,1); ++r.routes; }
            if (ports[i+3].hits&2) { add(ports,i,2,-3); ++r.routes; }
            if (ports[i+1].hits&10) { add(ports,i+2,0,4); ++r.routes; }
        }
        if (ports[6].hits&2) { add(ports,1,2,1); ++r.routes; }
        if (ports[1].hits&6) { add(ports,6,0,-3); ++r.routes; }
        for (unsigned i = 0; i < LEAVES; ++i) {
            ports[i].hits &= 4;
            r.signals += !!ports[i].hits;
        }
    }
    return r;
}

static void differential(Id4Policy policy) {
    Id4Runtime *rt = runtime(program,sizeof program,policy);
    Id4Unit leaves[LEAVES], pairs[4], quads[2];
    const Id4Link local[] = {{0,1,1,0,3},{0,0,9,2,1},{1,0,1,0,-1},{1,0,1,2,2}};
    const Id4Link district[] = {{0,2,8,1,1},{3,0,2,2,-3},{1,2,10,0,4}};
    const Id4Link cross[] = {{6,1,2,2,1},{1,6,6,0,-3}};
    for (unsigned i = 0; i < LEAVES; ++i)
        leaves[i] = (Id4Unit){.runtime=rt,.watch=pulse,.count=4};
    for (unsigned i = 0; i < 4; ++i)
        pairs[i] = (Id4Unit){.children=leaves+2*i,.arity=2,.forward=14,.links=local,.routes=4};
    for (unsigned i = 0; i < 2; ++i)
        quads[i] = (Id4Unit){.children=pairs+2*i,.arity=2,.forward=6,.links=district,.routes=3};
    Id4Unit root = {.children=quads,.arity=2,.forward=4,.links=cross,.routes=2};
    uint64_t caps[] = {1,3,13,127,UINT64_MAX};
    unsigned trials = 0, ties = 0, quiet = 0, rolled_back = 0, hidden = 0;
    uint64_t steps = 0, queries = 0;
    seed = 0x9873411;
    for (unsigned i = 0; i < 40; ++i) {
        Id4Port start[LEAVES] = {0};
        for (unsigned k = 0; k < LEAVES; ++k) {
            Id4State *s = &start[k].state;
            s->ram = i ? draw() : 0x10f;
            s->regs = i && i%3 == 0 ? draw() : 0x1000;
            s->pc = i && i%5 == 0 ? draw() : 2;
            s->flags = draw()&15;
            start[k].hits = draw();
        }
        for (unsigned rep = 0; rep < 5; ++rep) {
            root.fold = !!(rep&1);
            for (unsigned j = 0; j < 2; ++j) quads[j].fold = !!((j+rep)&1);
            for (unsigned j = 0; j < 4; ++j) pairs[j].fold = !!((j+i+rep)&1);
            unsigned limit = i ? draw()%321 : (rep < 2 ? 6 : 300);
            Id4Port expected[LEAVES];
            memcpy(expected,start,sizeof start);
            Id4TreeRun witness = reference(expected,limit);
            steps += witness.elapsed*LEAVES;
            for (size_t j = 0; j < sizeof caps/sizeof *caps; ++j) {
                Id4Port ports[LEAVES];
                memcpy(ports,start,sizeof start);
                Id4TreeRun r;
                CHECK(id4_tree_until(&root,ports,LEAVES,limit,caps[j],&r));
                CHECK(r.elapsed == witness.elapsed && r.signals == witness.signals && r.routes == witness.routes);
                CHECK(!r.saturated && r.queries >= r.committed_queries);
                CHECK(r.committed_queries >= (limit ? LEAVES : 0));
                CHECK((r.queries > r.committed_queries) == !!r.replays);
                CHECK(r.scalar+r.certified+r.folded >= LEAVES*r.elapsed);
                if (caps[j] == 1) CHECK(!r.replays && r.scalar+r.certified+r.folded == LEAVES*r.elapsed);
                compare(ports,expected,LEAVES);
                queries += r.queries;
                ++trials;
                ties += r.signals > 1;
                quiet += !r.signals;
                rolled_back += !!r.replays;
                hidden += !r.signals && r.routes;
            }
            memcpy(start,expected,sizeof start);
            start[draw()%LEAVES].state.ram ^= 0x101;
            start[draw()%LEAVES].state.flags ^= 2;
        }
    }
    CHECK(ties && quiet && rolled_back && hidden);
    printf("policy=%d comparisons=%u ties=%u quiet=%u hidden=%u rolled_back=%u reference_steps=%" PRIu64
           " leaf_queries=%" PRIu64 "\n",policy,trials,ties,quiet,hidden,rolled_back,steps,queries);
    id4_runtime_free(rt);
}

static void scale(void) {
    enum { MAX = 128, WINDOW = 128, LIMIT = 2048 };
    static const uint8_t code[] = {0x91,0xa4,0xb0,0x11,0xc0,0xd2,0xfc,0xb1,0x11,0xc1,0xd2,
                                   0xfb,0xb2,0x11,0xc2,0xd2,0xfb,0xb3,0x11,0xc3,0xfc};
    const Id4Watch watched[] = {
        {.op_mask=255,.op_value=0xc0,.mask.ram=1,.value.ram=1},
        {.op_mask=255,.op_value=0xc3}
    };
    const Id4Watch slow[] = {{.op_mask=255,.op_value=0xc3},{.op_mask=255,.op_value=0xc3}};
    Id4Runtime *rt = runtime(code,sizeof code,ID4_AUTO);
    Id4Unit leaves[MAX], groups[MAX/2];
    Id4Link links[MAX];
    const Id4Link local[] = {{0,1,1,0,1},{1,0,1,0,1}};
    for (unsigned n = 2; n <= MAX; n *= 4) for (unsigned dense = 0; dense <= (unsigned)(n > 2); ++dense) {
        unsigned hot = dense ? n : 2;
        Id4Port ref[MAX] = {0}, flat[MAX], nested[MAX];
        for (unsigned i = 0; i < n; ++i) {
            leaves[i] = (Id4Unit){.runtime=rt,.watch=i<hot ? watched : slow,.count=2};
            links[i] = (Id4Link){i,i^1,1,0,1};
            if (!(i&1)) groups[i/2] = (Id4Unit){
                .children=leaves+i,.arity=2,.links=local,.routes=i<hot ? 2 : 0,.forward=2};
            ref[i].state.ram = i<hot ? 0 : 0xf00;
        }
        memcpy(flat,ref,sizeof ref);
        memcpy(nested,ref,sizeof ref);
        uint64_t routes = 0, steps = 0, signals = 0;
        while (steps < LIMIT && !signals) {
            ++steps;
            for (unsigned i = 0; i < n; ++i) {
                Id4State *s = &ref[i].state;
                CHECK(s->pc < sizeof code);
                uint8_t op = code[s->pc];
                *s = id4_step(*s,op);
                ref[i].hits = op == 0xc3 ? 2 : 0;
                if (ref[i].hits) ++signals;
            }
            for (unsigned i = 0; i < hot; ++i) {
                if (ref[i].state.pc == 5 && (ref[i].state.ram&1)) ref[i].hits |= 1;
            }
            for (unsigned i = 0; i < hot; ++i) {
                if (ref[i].hits&1) { add(ref,i^1,0,1); ++routes; }
                ref[i].hits &= 2;
            }
        }
        Id4Unit base = {.arity=n,.children=leaves,.links=links,.routes=hot,.forward=2};
        Id4Unit tree = {.arity=n/2,.children=groups,.forward=UINT64_MAX};
        Id4TreeRun a,b;
        CHECK(id4_tree_until(&base,flat,n,LIMIT,WINDOW,&a));
        CHECK(id4_tree_until(&tree,nested,n,LIMIT,WINDOW,&b));
        CHECK(a.elapsed == steps && b.elapsed == steps && a.signals == signals && b.signals == signals);
        CHECK(a.routes == routes && b.routes == routes && routes);
        compare(flat,ref,n);
        compare(nested,ref,n);
        if (!dense && n == MAX) CHECK(b.queries < a.queries && b.replays);
        printf("leaves=%u hot=%u clocks=%" PRIu64 " routes=%" PRIu64 " signals=%" PRIu64
               " flat_queries=%" PRIu64 " tree_queries=%" PRIu64 " tree_replays=%" PRIu64
               " flat_scalar=%" PRIu64 " tree_scalar=%" PRIu64 "\n",n,hot,steps,routes,signals,
               a.queries,b.queries,b.replays,a.scalar,b.scalar);
    }
    id4_runtime_free(rt);
}

static void distant(void) {
    uint8_t quiet = 0xf0;
    Id4Runtime *rt = runtime(&quiet,1,ID4_COMPOSE);
    Id4Run probe;
    CHECK(id4_query(rt,NULL,0,id4_state_zero(),UINT64_MAX,256,1,&probe));
    CHECK(probe.elapsed == UINT64_MAX && probe.certified && probe.blocks);
    Id4Unit leaves[] = {{.runtime=rt},{.runtime=rt}};
    Id4Unit root = {.children=leaves,.arity=2,.forward=UINT64_MAX};
    Id4Port p[2] = {0};
    p[1].state.ram = UINT64_MAX;
    Id4TreeRun out;
    CHECK(id4_tree_until(&root,p,2,UINT64_MAX,UINT64_MAX,&out));
    CHECK(out.elapsed == UINT64_MAX && out.queries == 2 && out.saturated && out.certified == UINT64_MAX);
    CHECK(!out.signals && !out.routes && !out.replays && !p[0].state.ram && p[1].state.ram == UINT64_MAX);
    Id4Watch any = {0};
    Id4Unit one = {.runtime=rt,.watch=&any,.count=1};
    Id4Link opposite[] = {{0,0,1,6,1},{0,0,1,6,-1}};
    Id4Unit absorb = {.children=&one,.arity=1,.fold=true,.links=opposite,.routes=2};
    CHECK(id4_tree_until(&absorb,p,1,100,1,&out));
    CHECK(out.queries == 1 && out.folded == 99 && !out.saturated && out.routes == 200);
    CHECK(id4_tree_until(&absorb,p,1,UINT64_MAX,1,&out));
    CHECK(!out.signals && out.routes == UINT64_MAX && out.saturated && !p[0].hits);
    CHECK(out.elapsed == UINT64_MAX && out.queries == 1 && out.folded == UINT64_MAX-1);
    CHECK(id4_state_eq(p[0].state,id4_state_zero()));
    id4_runtime_free(rt);
    puts("full_horizon_saturation=pass");
}

static void folding(void) {
    Id4Runtime *rt = runtime(program,sizeof program,ID4_STEP);
    Id4Unit hot[] = {{.runtime=rt,.watch=pulse,.count=1},{.runtime=rt,.watch=pulse,.count=1}};
    Id4Link local[] = {{0,1,1,0,1},{1,0,1,0,1}};
    Id4Unit pair = {.children=hot,.arity=2,.links=local,.routes=2,.fold=true};
    Id4State orbit[96];
    orbit[0] = id4_state_zero();
    for (unsigned i = 1; i < 96; ++i) {
        uint8_t op = program[orbit[i-1].pc];
        orbit[i] = id4_step(orbit[i-1],op);
        CHECK((op == 0xc0) == !(i%5));
        if (op == 0xc0) {
            CHECK(orbit[i].ram&1);
            orbit[i].ram = (orbit[i].ram+1)&15;
        }
        if (i >= 45) CHECK(id4_state_eq(orbit[i],orbit[i-40]));
    }
    uint64_t caps[] = {1,3,5,8,63,UINT64_MAX};
    for (size_t j = 0; j < sizeof caps/sizeof *caps; ++j) {
        for (unsigned i = 0; i < 600; ++i) {
            Id4Port p[2] = {0};
            Id4TreeRun r;
            CHECK(id4_tree_until(&pair,p,2,i,caps[j],&r));
            CHECK(r.elapsed == i && r.routes == 2*(i/5) && !r.signals && !r.saturated && !r.replays);
            CHECK(r.scalar+r.folded == 2*i && !r.certified);
            CHECK(id4_state_eq(p[0].state,orbit[i<5 ? i : 5+(i-5)%40]));
            CHECK(id4_state_eq(p[1].state,p[0].state));
            if (i == 599) CHECK(r.folds && r.folded);
        }
    }
    enum { LAST = 11 };
    uint8_t code[2 + 5*LAST + 4] = {0x91,0xac};
    unsigned at = 2;
    for (unsigned d = 0; d <= LAST; ++d) {
        code[at++] = 0xb0 + d;
        code[at++] = 0x13;
        code[at++] = 0xc0 + d;
        if (d < LAST) code[at++] = 0xe2;
        code[at++] = d == 0 || d == LAST ? 0xfc : 0xfb;
    }
    uint64_t high = UINT64_C(1)<<(4*LAST);
    uint64_t alarm = 2+4*LAST+3;
    for (uint64_t n = high-1; n; n /= 16) alarm += 5*n;
    Id4Runtime *counter = runtime(code,at,ID4_COMPOSE);
    Id4Watch last = {.op_mask=255,.op_value=0xc0+LAST};
    Id4Run probe;
    CHECK(id4_query(counter,&last,1,id4_state_zero(),alarm*2,512,1,&probe));
    CHECK(probe.elapsed == alarm && probe.hits == 1 && probe.certified);
    Id4Unit modules[] = {pair,{.runtime=counter,.watch=&last,.count=1}};
    Id4Link host = {2,1,1,3,1};
    Id4Unit root = {.children=modules,.arity=2,.forward=1,.links=&host,.routes=1,.fold=true};
    uint64_t budgets[] = {alarm-1,alarm,alarm+1,2*alarm};
    for (size_t i = 0; i < 4; ++i) {
        Id4Port p[3] = {0};
        Id4TreeRun r;
        CHECK(id4_tree_until(&root,p,3,budgets[i],2*alarm,&r));
        uint64_t t = i ? alarm : alarm-1;
        CHECK(r.elapsed == t && r.signals == !!i && !r.saturated);
        CHECK(r.routes == 2*(t/5)+!!i && r.folded && r.folded <= 2*t && r.certified);
        CHECK(r.replays == (i>=2) && r.folds == 1+(i>=2));
        CHECK(r.queries >= r.committed_queries && (r.queries > r.committed_queries) == (i>=2));
        Id4State a = orbit[5+(t-5)%40];
        CHECK(id4_state_eq(p[0].state,a));
        if (i) a.ram += 0x1000;
        CHECK(id4_state_eq(p[1].state,a));
        Id4State b = {.pc=at-2+!!i,.ram=i ? high : 0,.regs=0x1001};
        CHECK(id4_state_eq(p[2].state,b));
        CHECK(!p[0].hits && !p[1].hits && p[2].hits == !!i);
        if (i == 3) printf("fold_checks=3600 clock=%" PRIu64 " routes=%" PRIu64 " folded=%" PRIu64
            " queries=%" PRIu64 " kept=%" PRIu64 " scalar=%" PRIu64 " certified=%" PRIu64 "\n",
            t,r.routes,r.folded,r.queries,r.committed_queries,r.scalar,r.certified);
    }
    id4_runtime_free(counter);
    id4_runtime_free(rt);
}

int main(void) {
    folding();
    invalid_and_edges();
    differential(ID4_STEP);
    differential(ID4_AUTO);
    differential(ID4_COMPOSE);
    scale();
    distant();
}
