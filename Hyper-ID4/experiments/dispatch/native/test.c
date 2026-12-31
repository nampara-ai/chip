#include "dispatch.c"
#include <stdio.h>
#include <inttypes.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"line %d %s\n",__LINE__,#x); exit(1); } } while (0)
enum { CAP=8, EDGES=24 };
static uint64_t key, checks, observed, always, removed, steps, ties, folded, replay, links;

static uint64_t draw(void) {
    return id4_mix64(++key);
}

static Id4State random_state(void) {
    Id4State s;
    s.ram = draw();
    s.regs = draw();
    s.flags = draw()&15;
    s.pc = draw();
    return s;
}

static bool hit(Id4State post, unsigned op, Id4Watch w) {
    return (op&w.op_mask) == (w.op_value&w.op_mask) &&
           (post.pc&w.mask.pc) == (w.value.pc&w.mask.pc) &&
           (post.flags&w.mask.flags) == (w.value.flags&w.mask.flags) &&
           (post.regs&w.mask.regs) == (w.value.regs&w.mask.regs) &&
           (post.ram&w.mask.ram) == (w.value.ram&w.mask.ram);
}

static void gates(void) {
    for (unsigned op = 0; op < 256; ++op) for (unsigned pc = 0; pc < 256; ++pc)
        for (unsigned f = 0; f < 16; ++f) {
            Id4State s = random_state();
            s.flags = f;
            s.pc = pc;
            Id4State post = id4_step(s,op), mask = random_state();
            Id4Watch w = {.value=post,.mask=mask,.op_mask=draw(),.op_value=op};
            for (unsigned j = 0; j < 4; ++j) {
                if (j == 1) w.mask = (Id4State){.pc=255};
                if (j == 2) w.value.pc++;
                if (j == 3) {
                    w.mask = mask;
                    w.value = random_state();
                }
                int decision = gate(&w,op,pc);
                bool event = hit(post,op,w);
                CHECK(decision || !event);
                CHECK(decision != 2 || event);
                ++observed;
                always += decision == 2;
                removed += !decision;
            }
        }
    CHECK(always && removed);
}

static Receipt oracle(const Id4Rom *roms, const Device *dev, size_t n, const Wire *w, size_t m,
                      Id4Port *p, uint64_t budget) {
    Receipt r = {0};
    for (size_t i = 0; i < n; ++i) p[i].hits = 0;
    while (r.elapsed < budget && !r.signals) {
        ++r.elapsed;
        for (size_t i = 0; i < n; ++i) {
            unsigned op = roms[i].bytes[p[i].state.pc];
            p[i].state = id4_step(p[i].state,op);
            p[i].hits = 0;
            for (size_t j = 0; j < dev[i].count; ++j)
                if (hit(p[i].state,op,dev[i].watch[j])) p[i].hits |= UINT64_C(1)<<j;
        }
        uint8_t adds[CAP][16] = {{0}}, xors[CAP][16] = {{0}};
        uint8_t set[CAP][16] = {{0}}, written[CAP][16] = {{0}};
        for (size_t j = 0; j < m; ++j) {
            Wire a = w[j];
            if (!(a.trigger&p[a.source].hits)) continue;
            Id4State s = p[a.source].state;
            uint64_t words[] = {s.ram,s.regs,s.flags,s.pc};
            int data = (words[a.field]>>(4*a.index))&15;
            uint8_t value = (data*a.scale+a.bias+2048)%16;
            if (a.mode == WRITE_SET) {
                written[a.target][a.digit] = 1;
                set[a.target][a.digit] = value;
            } else if (a.mode == WRITE_XOR) xors[a.target][a.digit] ^= value;
            else adds[a.target][a.digit] += value;
            ++r.routed;
        }
        for (size_t i = 0; i < n; ++i) {
            uint64_t y = 0;
            for (unsigned d = 0; d < 16; ++d) {
                uint64_t value = written[i][d] ? set[i][d] : (p[i].state.ram>>(4*d))&15;
                y |= (((value^xors[i][d])+adds[i][d])&15)<<(4*d);
            }
            p[i].state.ram = y;
            p[i].hits &= dev[i].publish;
            r.signals += !!p[i].hits;
        }
    }
    return r;
}

static bool same(const Id4Port *a, const Id4Port *b, size_t n, Receipt x, Receipt y) {
    if (x.elapsed != y.elapsed || x.routed != y.routed || x.signals != y.signals) return false;
    for (size_t i = 0; i < n; ++i)
        if (a[i].hits != b[i].hits || !id4_state_eq(a[i].state,b[i].state)) return false;
    return true;
}

static void simulate(unsigned trial) {
    Id4Rom images[CAP];
    Id4Watch watches[CAP][64] = {0};
    Wire edges[EDGES];
    Device d[CAP];
    Id4Port start[CAP] = {0};
    size_t n = 3+draw()%6;
    for (size_t i = 0; i < n; ++i) {
        uint8_t code[256];
        for (unsigned j = 0; j < 256; ++j) code[j] = draw();
        Id4State s = random_state();
        unsigned lane = draw()%16;
        if (i == 0) s.pc = 254;
        if (trial%4) {
            uint8_t pc = s.pc;
            code[pc++] = 0xb0+lane;
            code[pc++] = 16+draw()%128;
            code[pc++] = 0xc0+lane;
            code[pc++] = draw()%2 ? 0xe2 : 0xd2;
            code[pc++] = 0x60;
            code[pc] = 0xfb;
        }
        id4_rom_init(images+i,code,256);
        start[i].state = s;
        unsigned count = i ? 4+draw()%5 : 64;
        Id4Watch *w = watches[i];
        w[0] = (Id4Watch){.op_mask=240,.op_value=192};
        w[1] = w[0];
        w[1].mask.regs = 7;
        w[1].value.regs = draw()&7;
        w[2] = (Id4Watch){.op_mask=255,.op_value=0xc0,.mask={.ram=1,.regs=1},.value.ram=1};
        for (unsigned j = 3; j+1 < count; ++j) {
            w[j].mask = random_state();
            w[j].value = random_state();
            w[j].op_mask = draw();
            w[j].op_value = draw();
        }
        w[count-1] = w[0];
        uint64_t public = trial%5 == 0 ? 0 : trial%5 == 1 ? UINT64_MAX : trial%5 == 2 ? 2 : UINT64_C(1)<<63;
        d[i] = (Device){NULL,w,count,public};
    }
    for (size_t j = 0; j < EDGES; ++j) {
        Wire a = {0};
        a.source = draw()%n;
        a.target = draw()%n;
        a.trigger = j%3 ? (1+draw()%15) : UINT64_C(1)<<63;
        a.field = draw()%4;
        a.index = draw()%((unsigned[]){16,4,1,2})[a.field];
        a.digit = j%2 ? draw()%16 : 0;
        a.scale = (int)(draw()%256)-128;
        a.bias = (int)(draw()%256)-128;
        a.mode = draw()%3;
        edges[j] = a;
    }
    Dispatch *plans[3];
    for (int j = 0; j < 3; ++j) {
        plans[j] = dispatch_compile(images,d,n,edges,EDGES,j);
        CHECK(plans[j]);
        DispatchStats info = dispatch_stats(plans[j]);
        CHECK(info.live_watches+n <= info.watches && info.live_links <= EDGES);
    }
    for (unsigned ep = 0; ep < 12; ++ep) {
        if (ep) {
            size_t i = draw()%n;
            start[i].state.ram ^= draw();
            start[i].state.regs ^= draw();
            start[i].state.flags ^= draw()&15;
            if (ep%4 == 0) start[i].state.pc = draw();
        }
        uint64_t limit = ep ? draw()%615 : 3;
        if (ep == 1) limit = 0;
        uint64_t window = ((uint64_t[]){1,71,1024,UINT64_MAX})[ep%4];
        Id4Port expected[CAP];
        memcpy(expected,start,sizeof expected);
        Receipt ref = oracle(images,d,n,edges,EDGES,expected,limit);
        links += ref.routed;
        ties += ref.signals > 1;
        steps += n*ref.elapsed;
        for (unsigned j = 0; j < 3; ++j) {
            Id4Port result[CAP];
            memcpy(result,start,sizeof result);
            Receipt r;
            CHECK(dispatch_run(plans[j],result,n,limit,window,&r));
            CHECK(same(expected,result,n,ref,r));
            CHECK(!r.saturated && r.scalar+r.native+r.certified+r.folded >= r.elapsed*n);
            if (!r.replays) CHECK(r.scalar+r.native+r.certified+r.folded == r.elapsed*n);
            if (j == 1) CHECK(!r.native && !r.certified && !r.folded && !r.queries);
            ++checks;
            replay += !!r.replays;
            folded += !!r.folded;
        }
        memcpy(start,expected,sizeof start);
    }
    for (unsigned j = 0; j < 3; ++j) dispatch_free(plans[j]);
}

static void controls(void) {
    Id4Rom rom[2];
    uint8_t first[] = {0x91,0xc0,0xfe};
    id4_rom_init(rom,first,3);
    rom[1] = rom[0];
    Id4Watch w[] = {
        {.op_mask=255,.op_value=0xc0,.mask.pc=255,.value.pc=15},
        {.op_mask=255,.op_value=0xc0,.mask.pc=255,.value.pc=2},
        {.op_mask=255,.op_value=0x91,.mask.regs=15,.value.regs=4},
        {.op_mask=255,.op_value=0xc0}
    };
    Device d[] = {{NULL,w,4,8},{NULL,w,4,8}};
    Wire edge = {0,1,7,SOURCE_RAM,0,0,2,-1,WRITE_ADD};
    CHECK(!dispatch_compile(NULL,d,2,NULL,0,0));
    CHECK(!dispatch_compile(rom,d,SIZE_MAX,NULL,0,0));
    CHECK(!dispatch_compile(rom,d,2,NULL,1,0));
    edge.target = 2;
    CHECK(!dispatch_compile(rom,d,2,&edge,1,0));
    edge.target = 1;
    d[0].count = 65;
    CHECK(!dispatch_compile(rom,d,2,&edge,1,0));
    d[0].count = 4;
    edge.index = 16;
    CHECK(!dispatch_compile(rom,d,2,&edge,1,0));
    edge.index = 0;
    edge.trigger = 5;
    Dispatch *s = dispatch_compile(rom,d,2,&edge,1,0);
    CHECK(s && dispatch_stats(s).groups == 2 && !dispatch_stats(s).live_links);
    dispatch_free(s);
    edge.trigger = 7;
    Dispatch *p = dispatch_compile(rom,d,2,&edge,1,DISPATCH_DENSE);
    CHECK(p && p->state.groups == 1 && p->state.live_links == 1 && p->state.live_watches == 3);
    Id4Port result[2] = {0}, expected[2] = {0};
    Receipt r = {.elapsed=5}, ref = oracle(rom,d,2,&edge,1,expected,10);
    result[1].state.flags = 16;
    CHECK(!dispatch_run(p,result,2,10,10,&r) && result[1].state.flags == 16 && r.elapsed == 5);
    CHECK(!dispatch_run(p,result,2,10,0,&r));
    CHECK(!dispatch_run(p,result,1,10,1,&r));
    memset(w,0,sizeof w);
    memset(rom,0,sizeof rom);
    memset(d,0,sizeof d);
    memset(&edge,0,sizeof edge);
    for (int j = 0; j <= 4; ++j) {
        if (j == 1) p->code[0].gate[1].always ^= 2;
        if (j == 2) p->wire[0].bias++;
        if (j == 3) p->code[1].source[0] ^= 1;
        if (j == 4) p->code[0].op[0]++;
        memset(result,0,sizeof result);
        CHECK(dispatch_run(p,result,2,10,10,&r));
        CHECK(same(result,expected,2,r,ref) == (j == 0));
        if (j == 1) p->code[0].gate[1].always ^= 2;
        if (j == 2) p->wire[0].bias--;
        if (j == 3) p->code[1].source[0] ^= 1;
    }
    dispatch_free(p);
}

static void far(void) {
    Id4Rom image;
    uint8_t byte = 0xf0;
    id4_rom_init(&image,&byte,1);
    Device a = {0};
    Dispatch *p = dispatch_compile(&image,&a,1,NULL,0,DISPATCH_AUTO);
    Id4Port port = {.state.ram=7};
    Receipt r;
    CHECK(p && dispatch_run(p,&port,1,UINT64_MAX,UINT64_MAX,&r));
    CHECK(!r.saturated && r.elapsed == UINT64_MAX && r.certified && r.native && !r.signals);
    CHECK(port.state.ram == 7 && !port.state.pc && !port.state.flags && !port.state.regs);
    CHECK(dispatch_run(p,&port,1,2048,2048,&r) && p->state.saturated);
    dispatch_free(p);
}

int main(int argc, char **argv) {
    if (argc != 2 || strlen(argv[1]) != 16 || strspn(argv[1],"0123456789abcdefABCDEF") != 16) return 2;
    key = strtoull(argv[1],NULL,16);
    gates();
    controls();
    far();
    for (unsigned trial = 0; trial < 128; ++trial) simulate(trial);
    CHECK(ties && replay && checks == 4608 && links);
    printf("seed=%s gates=%"PRIu64" rejected=%"PRIu64" unconditional=%"PRIu64
           " mutations=4 checks=%"PRIu64" tied=%"PRIu64" steps=%"PRIu64
           " links=%"PRIu64" folded=%"PRIu64" replay=%"PRIu64" max_clock=pass\n",
           argv[1],observed,removed,always,checks,ties,steps,links,folded,replay);
}
