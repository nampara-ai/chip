#include "../../layer4/jit_compiler.c"

enum { WALK_LIMIT = 131072 };
static Id4State trail[WALK_LIMIT];
static unsigned lookup[2*WALK_LIMIT];

static unsigned first_repeat(const Id4Rom *rom, unsigned *period) {
    bool visited[256] = {false};
    Id4State s = id4_state_zero();
    unsigned header = 256;
    *period = 0;
    for (unsigned t = 0; t < WALK_LIMIT; ++t) {
        if (header == 256 && visited[s.pc]) header = s.pc;
        visited[s.pc] = true;
        unsigned pos = id4_state_hash(s) % (2*WALK_LIMIT);
        while (lookup[pos] && !id4_state_eq(s, trail[lookup[pos]-1]))
            pos = (pos+1) % (2*WALK_LIMIT);
        if (lookup[pos]) {
            *period = t+1-lookup[pos];
            break;
        }
        lookup[pos] = t+1;
        trail[t] = s;
        s = id4_step_rom(s,rom);
    }
    return header;
}

static bool direct_path(Region *r, const Id4Rom *rom, unsigned head) {
    memset(r,0,sizeof *r);
    unsigned pc = head;
    do {
        uint8_t b = rom->bytes[pc];
        if (r->used[pc] || (b >= 0xd0 && b < 0xf0)) return false;
        r->used[pc] = true;
        r->written |= writes(b);
        if (accessed_bits(b) > r->memory_width) r->memory_width = accessed_bits(b);
        r->level[r->entry.length++] = (Level){pc,pc,0};
        pc = after(pc,b);
    } while (pc != head);
    entry_constants(r,rom,head);
    return true;
}

static unsigned support(const Logic *logic, const Wiring *w) {
    bool used[MAX_GATES] = {false};
    for (unsigned i=0; i<STATE_BITS; ++i)
        if (w->bit[i] != INPUT_BASE+i) used[w->bit[i]] = true;
    for (unsigned i=logic->next; i>FIRST_GATE;) {
        const Gate *g = &logic->g[--i];
        if (used[i]) used[g->a] = used[g->b] = true;
    }
    unsigned inputs = 0;
    for (unsigned i=0; i<STATE_BITS; ++i) inputs += used[INPUT_BASE+i];
    return inputs;
}

static void probe(const Id4Rom *rom, FILE *sink) {
    bool target[256] = {false};
    unsigned period, head = first_repeat(rom,&period);
    for (unsigned j = 0; j < 256; ++j) {
        uint8_t ins = rom->bytes[j];
        if (ins >= 0xd0 && (ins & 8)) target[branch_to(j,ins)] = true;
    }
    Id4State s0 = id4_state_zero();
    while (s0.pc != head) s0 = id4_step_rom(s0,rom);
    unsigned first = 0;
    do {
        s0 = id4_step_rom(s0,rom);
        ++first;
    } while (s0.pc != head);
    Entry plans[256] = {0};
    plan_regions(sink,rom,plans,true);
    unsigned targets = 0, minimum = 85, smallest_candidate = 85;
    unsigned carry = 0, cascade = 0, stride = 0, controllers = 0;
    for (unsigned j = 0; j < 256; ++j) {
        Controller c = {.bits=85};
        bool fits = controller_domain(&c,rom,j);
        if (c.bits < minimum) minimum = c.bits;
        if (!target[j]) continue;
        ++targets;
        if (c.bits < smallest_candidate) smallest_candidate = c.bits;
        if (fits) {
            uint8_t edges[3U << CTL_BITS];
            controllers += controller_fill(&c,rom,j,edges);
        }
        Carry p;
        Cascade q;
        Stride s;
        carry += certify_carry(&p,rom,j);
        cascade += certify_cascade(&q,rom,j);
        stride += certify_stride(&s,rom,j);
    }
    Controller c = {0};
    uint8_t edges[3U << CTL_BITS];
    bool accepted = controller_domain(&c,rom,head) && controller_fill(&c,rom,head,edges);
    Region r;
    Logic l;
    Wiring w;
    bool balanced = discover(&r,rom,head);
    bool straight = !balanced && direct_path(&r,rom,head);
    bool lowered = (balanced || straight) && lower_region(&r,rom,&l,&w);
    bool affine = lowered && emit_linear_exact(sink,head,&r,&l,&w);
    unsigned len = lowered ? r.entry.length : 0;
    unsigned inputs = lowered ? support(&l,&w) : 0;
    printf("%u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u %u\n",
           head,first,period,targets,target[head],c.bits,c.mask,minimum,smallest_candidate,accepted,
           c.entry.length,controllers,carry,cascade,stride,balanced,straight,lowered,affine,len,inputs,plans[head].length);
}

int main(int argc, char **argv) {
    if (argc != 2 && argc != 3) return 2;
    size_t n = strlen(argv[1]);
    if (!n || n > 512 || n % 2) return 2;
    uint8_t bytes[256];
    for (size_t i=0; i<n/2; ++i)
        if (sscanf(argv[1]+2*i,"%2hhx",bytes+i)!=1) return 2;
    Id4Rom rom;
    id4_rom_init(&rom,bytes,n/2);
    if (argc == 3) {
        Id4State s = {.ram=strtoull(argv[2],NULL,16)};
        for (unsigned k=1; k<=512; ++k) {
            s = id4_step_rom(s,&rom);
            if (!s.pc) {
                printf("%u\n",k);
                return 0;
            }
        }
        return 1;
    }
    FILE *sink = fopen("/dev/null","w");
    if (!sink) return 1;
    probe(&rom,sink);
    return fclose(sink) != 0;
}
