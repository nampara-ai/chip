#include "map.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

enum { WIDTH = 16, CASES = 128, EPISODES = 12 };
static uint64_t seed, steps, routes, calls, folds, replays, ties, hidden, groups;
static unsigned trial, episode;

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"network %u episode %u line %d %s\n",trial,episode,__LINE__,#x); exit(1); } } while (0)

static uint64_t draw(void) {
    return id4_mix64(++seed);
}

static size_t components(const Id4Unit *u) {
    unsigned reach[WIDTH], seen = 0;
    size_t count = 0;
    for (size_t i = 0; i < u->arity; ++i) reach[i] = 1u<<i;
    for (size_t k = 0; k < u->routes; ++k) {
        Id4Link l = u->links[k];
        if ((l.trigger & u->forward) == l.trigger) continue;
        reach[l.source] |= 1u<<l.target;
        reach[l.target] |= 1u<<l.source;
    }
    for (size_t k = 0; k < u->arity; ++k)
        for (size_t i = 0; i < u->arity; ++i)
            if (reach[i] & (1u<<k)) reach[i] |= reach[k];
    for (size_t i = 0; i < u->arity; ++i) {
        if (!(seen & (1u<<i))) ++count;
        seen |= reach[i];
    }
    return count;
}

static bool match(Id4State s, uint8_t op, Id4Watch w) {
    return (s.ram&w.mask.ram) == (w.value.ram&w.mask.ram) &&
           (s.regs&w.mask.regs) == (w.value.regs&w.mask.regs) &&
           (s.flags&w.mask.flags) == (w.value.flags&w.mask.flags) &&
           (s.pc&w.mask.pc) == (w.value.pc&w.mask.pc) &&
           (op&w.op_mask) == (w.op_value&w.op_mask);
}

static Id4TreeRun reference(const Id4Unit *u, const Id4Rom *rom, Id4Port *p, uint64_t limit) {
    Id4TreeRun r = {0};
    for (size_t i = 0; i < u->arity; ++i) p[i].hits = 0;
    while (r.elapsed < limit && !r.signals) {
        ++r.elapsed;
        int delta[WIDTH][16] = {{0}};
        for (size_t i = 0; i < u->arity; ++i) {
            const Id4Unit *leaf = u->children+i;
            uint8_t op = rom[i].bytes[p[i].state.pc];
            p[i].state = id4_step(p[i].state,op);
            p[i].hits = 0;
            for (size_t j = 0; j < leaf->count; ++j)
                if (match(p[i].state,op,leaf->watch[j])) p[i].hits |= UINT64_C(1)<<j;
        }
        for (size_t i = 0; i < u->routes; ++i) {
            Id4Link l = u->links[i];
            if (p[l.source].hits & l.trigger) {
                delta[l.target][l.digit] += l.delta;
                ++r.routes;
            }
        }
        for (size_t i = 0; i < u->arity; ++i) {
            uint64_t ram = p[i].state.ram;
            for (unsigned d = 0; d < 16; ++d) if (delta[i][d]) {
                unsigned shift = 4*d;
                uint64_t v = ((ram>>shift)+(uint64_t)delta[i][d])&15;
                ram = (ram&~(UINT64_C(15)<<shift)) | (v<<shift);
            }
            p[i].state.ram = ram;
            p[i].hits &= u->forward;
            r.signals += p[i].hits != 0;
        }
    }
    return r;
}

static void invalid(Id4Runtime *rt) {
    Id4Watch w = {0};
    Id4Unit leaf = {.runtime=rt,.watch=&w,.count=1};
    Id4Link l = {0,0,1,15,-128};
    Id4Unit root = {.children=&leaf,.arity=1,.links=&l,.routes=1};
    CHECK(!id4_partition_new(NULL,false) && !id4_partition_count(NULL));
    id4_partition_free(NULL);
    CHECK(!id4_partition_new(&leaf,false));
    Id4Partition *p = id4_partition_new(&root,true);
    CHECK(p && id4_partition_count(p) == 1);
    Id4Port port = {.hits=32};
    Id4TreeRun r = {.routes=42};
    CHECK(!id4_partition_until(NULL,&port,1,5,1,&r));
    CHECK(!id4_partition_until(p,NULL,1,5,1,&r));
    CHECK(!id4_partition_until(p,&port,1,5,1,NULL));
    CHECK(!id4_partition_until(p,&port,2,5,1,&r));
    CHECK(!id4_partition_until(p,&port,1,5,0,&r));
    port.state.flags = 16;
    CHECK(!id4_partition_until(p,&port,1,5,1,&r));
    CHECK(port.state.flags == 16 && port.hits == 32 && r.routes == 42);
    id4_partition_free(p);
#define REJECT(field,bad,good) do { field = bad; CHECK(!id4_partition_new(&root,false)); field = good; } while (0)
    REJECT(root.arity,0,1);
    REJECT(root.arity,SIZE_MAX,1);
    REJECT(root.routes,SIZE_MAX,1);
    REJECT(root.links,NULL,&l);
    REJECT(root.children,NULL,&leaf);
    REJECT(leaf.runtime,NULL,rt);
    REJECT(leaf.fold,true,false);
    REJECT(leaf.arity,1,0);
    REJECT(leaf.count,65,1);
    REJECT(leaf.watch,NULL,&w);
    REJECT(w.mask.flags,16,0);
    REJECT(l.source,1,0);
    REJECT(l.target,1,0);
    REJECT(l.trigger,0,1);
    REJECT(l.digit,16,15);
#undef REJECT
}

static uint64_t queries(const Id4Unit *u) {
    uint64_t total = 0;
    for (size_t i = 0; i < u->arity; ++i) {
        Id4Stats s = id4_stats(u->children[i].runtime);
        CHECK(s.stepped_calls == s.queries && !s.compiled_calls);
        total += s.queries;
    }
    return total;
}

static void network(void) {
    Id4Rom rom[WIDTH];
    Id4Unit leaves[WIDTH];
    Id4Port p[WIDTH];
    Id4Watch w[WIDTH][64] = {0};
    Id4Link links[4*WIDTH];
    uint8_t start[WIDTH], digit[WIDTH];
    size_t n = 5+draw()%(WIDTH-4);
    unsigned mode = trial%8;
    uint64_t top = UINT64_C(1)<<63;
    uint64_t forward = mode == 1 ? UINT64_MAX : mode < 3 ? 0 : (draw()&14) | top;
    bool private_pair = mode == 0 && trial%16 == 0;
    if (trial == 3) forward = top|2;
    for (size_t i = 0; i < n; ++i) {
        start[i] = i ? draw()%256 : 254;
        digit[i] = draw()%16;
        uint8_t bytes[256] = {0}, pc = start[i];
        bytes[pc++] = 0xb0+digit[i];
        bytes[pc++] = draw()%2 ? 0x11 : 0x21;
        bytes[pc++] = 0xc0+digit[i];
        if (draw()%2) {
            bytes[pc++] = draw()%2 ? 0xe2 : 0xd2;
            bytes[pc++] = 0x60;
        }
        bytes[pc] = (uint8_t)(start[i]-pc);
        if (!mode && !i) bytes[start[i]] = 0xf0;
        id4_rom_init(rom+i,bytes,sizeof bytes);
        uint64_t x = draw();
        p[i] = (Id4Port){{draw(),(x&65535)|16,start[i],(x>>16)&15},UINT64_MAX};
        if (mode > 1) p[i].state.pc += draw()%4;
        w[i][0] = (Id4Watch){.op_mask=240,.op_value=192};
        w[i][1] = w[i][2] = w[i][3] = w[i][0];
        w[i][1].mask.ram = UINT64_C(3)<<(4*digit[i]);
        w[i][1].value.ram = draw();
        w[i][2].mask.flags = 3;
        w[i][2].value.flags = draw()%16;
        w[i][3].mask.regs = 7;
        w[i][3].value.regs = draw()%16;
        for (size_t j = 4; j < 63; ++j) w[i][j] = (Id4Watch){.op_mask=255,.op_value=0x88};
        w[i][63] = w[i][0];
        w[i][63].mask.pc = 255;
        w[i][63].value.pc = start[i]+3;
        if (private_pair && !i) w[i][0] = (Id4Watch){.op_mask=255,.op_value=0xf0};
        if (trial == 3) {
            p[i].state.pc = start[i]+(i == 1 ? 2 : 0);
            w[i][1] = w[i][0];
        }
        size_t count = i == 0 ? 64 : (i+1 == n && mode > 1 ? 0 : 4);
        leaves[i] = (Id4Unit){.runtime=id4_runtime_new(rom+i,(Id4Options){.policy=ID4_STEP}),
                              .watch=w[i],.count=count};
        CHECK(leaves[i].runtime);
    }
    if (!trial) invalid(leaves[0].runtime);
    size_t k = 0;
    if (private_pair) {
        links[k++] = (Id4Link){0,0,1,15,7};
        links[k++] = (Id4Link){0,0,1,15,-7};
    }
    if (mode) {
        links[k++] = (Id4Link){0,2,top|1,digit[2],7};
        links[k++] = (Id4Link){0,2,top|1,digit[2],-7};
        links[k++] = (Id4Link){0,1,top,digit[1],-3};
        links[k++] = (Id4Link){2,2,1,15,-128};
        size_t total = trial == 3 ? k : k+draw()%(3*n);
        while (k < total) {
            size_t a = draw()%n;
            size_t b = draw()%n;
            uint64_t mask = 1+draw()%15;
            if (mode >= 4 && a%3 != b%3) mask = top;
            int delta = (int)(draw()%256)-128;
            links[k++] = (Id4Link){a,b,mask,digit[b],delta};
        }
    }
    Id4Unit root = {.arity=n,.children=leaves,.links=k ? links : NULL,.routes=k,.forward=forward};
    size_t expected = components(&root);
    groups += expected;
    Id4Partition *plans[2];
    for (unsigned f = 0; f < 2; ++f) {
        plans[f] = id4_partition_new(&root,f);
        CHECK(plans[f] && id4_partition_count(plans[f]) == expected);
    }
    for (episode = 0; episode < EPISODES; ++episode) {
        if (episode) {
            size_t a = draw()%n;
            p[a].state.ram ^= draw();
            p[a].state.regs ^= 1+draw()%65535;
            p[a].state.flags ^= 1+draw()%15;
            if (episode%3 == 0) p[a].state.pc = start[a];
        }
        uint64_t limit = episode == 0 ? 3 : episode == 1 ? 0 : 1+draw()%199;
        uint64_t window = episode == 2 ? 1 : episode == 3 ? UINT64_MAX : 1+draw()%97;
        if (!mode && episode == 3) limit = window = 257;
        if (trial == 3 && !episode) window = limit;
        Id4Port initial[WIDTH];
        memcpy(initial,p,n*sizeof *p);
        Id4TreeRun want = reference(&root,rom,p,limit);
        steps += want.elapsed*n;
        routes += want.routes;
        ties += want.signals > 1;
        hidden += !want.signals && want.routes;
        if (mode == 1 && !episode) CHECK(want.elapsed == 3 && want.signals == n);
        if (private_pair && episode == 3) CHECK(want.routes == 2*limit);
        for (unsigned f = 0; f < 2; ++f) {
            Id4Port got[WIDTH];
            memcpy(got,initial,n*sizeof *p);
            Id4TreeRun r;
            uint64_t before = queries(&root);
            CHECK(id4_partition_until(plans[f],got,n,limit,window,&r));
            CHECK(r.elapsed == want.elapsed && r.signals == want.signals && r.routes == want.routes);
            for (size_t i = 0; i < n; ++i)
                CHECK(p[i].hits == got[i].hits && id4_state_eq(p[i].state,got[i].state));
            CHECK(!r.saturated && !r.certified && r.queries == queries(&root)-before);
            CHECK(r.queries >= r.committed_queries && (r.queries > r.committed_queries) == !!r.replays);
            CHECK((r.windows != 0) == (limit != 0) && r.scalar >= r.queries);
            CHECK((f || !r.folds) && (r.folds || !r.folded));
            CHECK(r.scalar+r.folded >= n*r.elapsed && r.folded <= n*r.elapsed);
            if (!r.replays) CHECK(r.scalar+r.folded == n*r.elapsed);
            if (window == 1) CHECK(!r.replays && r.queries == n*r.elapsed && r.windows == (expected+1)*r.elapsed);
            if (f && private_pair && episode == 3) CHECK(r.folded >= limit-1);
            if (trial == 3 && !episode) CHECK(r.replays);
            ++calls;
            folds += !!r.folded;
            replays += !!r.replays;
        }
    }
    for (unsigned f = 0; f < 2; ++f) id4_partition_free(plans[f]);
    for (size_t i = 0; i < n; ++i) id4_runtime_free(leaves[i].runtime);
}

int main(int argc, char **argv) {
    if (argc != 2 || strlen(argv[1]) != 16 || strspn(argv[1],"0123456789abcdefABCDEF") != 16) return 2;
    seed = strtoull(argv[1],NULL,16);
    for (trial = 0; trial < CASES; ++trial) network();
    CHECK(folds && replays && hidden && ties && calls == 2*CASES*EPISODES);
    printf("seed=%s networks=%d groups=%" PRIu64 " episodes=%d edits=%d steps=%" PRIu64
           " routes=%" PRIu64 " ties=%" PRIu64 " quiet_routes=%" PRIu64
           " calls=%" PRIu64 " folded_calls=%" PRIu64 " replay_calls=%" PRIu64 "\n",
           argv[1],CASES,groups,CASES*EPISODES,CASES*(EPISODES-1),steps,routes,ties,hidden,calls,folds,replays);
    return 0;
}
