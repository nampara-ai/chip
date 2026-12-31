#define _POSIX_C_SOURCE 200809L
#include "jit_compiler.h"
#include <dlfcn.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include "packed_loop.h"
#include "carry.h"
#include "cascade.h"
#include "controller.h"
#include "stride.h"
#include <stdatomic.h>
#include "stream.h"

static double now_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static void emit_op_body(FILE *fp, uint8_t instr) {
    const char *rn[4] = {"r0", "r1", "r2", "r3"};
    uint8_t op = (uint8_t)(instr >> 4);
    uint8_t x = (uint8_t)(instr & 0xFU);
    int d = (int)(x >> 2);
    int s = (int)(x & 3U);

    switch (op) {
        case 0: break;
        case 1:
            fprintf(fp,
                "  { uint32_t a=%s, b=%s, res=a+b;\n"
                "    uint32_t ov=(~(a^b)&(a^res))&8U;\n"
                "    uint32_t tf=(res>=16U?2U:0U)|ov;\n"
                "    uint32_t v=res&15U; %s=v;\n"
                "    f=(tf&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[s], rn[d]);
            break;
        case 2:
            fprintf(fp,
                "  { uint32_t a=%s, rhs=%s^15U, res=a+rhs+1U;\n"
                "    uint32_t ov=(~(a^rhs)&(a^res))&8U;\n"
                "    uint32_t tf=(res>=16U?2U:0U)|ov;\n"
                "    uint32_t v=res&15U; %s=v;\n"
                "    f=(tf&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[s], rn[d]);
            break;
        case 3:
            fprintf(fp, "  { uint32_t v=(%s & %s)&15U; %s=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[s], rn[d]);
            break;
        case 4:
            fprintf(fp, "  { uint32_t v=(%s | %s)&15U; %s=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[s], rn[d]);
            break;
        case 5:
            fprintf(fp, "  { uint32_t v=(%s ^ %s)&15U; %s=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[s], rn[d]);
            break;
        case 6:
            fprintf(fp, "  { uint32_t v=(15U ^ %s)&15U; %s=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[d]);
            break;
        case 7:
            fprintf(fp, "  { uint32_t a=%s, v=(a<<1)&15U; uint32_t tf=(f&8U)|((a&8U)>>2); %s=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[d]);
            break;
        case 8:
            fprintf(fp, "  { uint32_t a=%s, v=(a>>1)&15U; uint32_t tf=(f&8U)|((a&1U)<<1); %s=v; f=(tf&10U)|(v==0U)|((v&8U)>>1); }\n", rn[d], rn[d]);
            break;
        case 9:
            fprintf(fp, "  r0 = %uU;\n", x);
            break;
        case 10:
            fprintf(fp, "  %s = %s;\n", rn[d], rn[s]);
            break;
        case 11:
            fprintf(fp, "  { uint32_t v=(uint32_t)((ram>>%u)&15ULL); r0=v; f=(f&10U)|(v==0U)|((v&8U)>>1); }\n", 4U * x);
            break;
        case 12:
            fprintf(fp, "  ram = (ram & ~(%lluULL)) | ((uint64_t)r0 << %u);\n", (unsigned long long)(15ULL << (4U * x)), 4U * x);
            break;
        default:
            break;
    }
}

static unsigned short_loop(const Id4Rom *rom, uint8_t head, uint8_t *path) {
    uint8_t pc = head;
    unsigned forks = 0;
    for (unsigned n = 0; n < 32; ++n) {
        for (unsigned k = 0; k < n; ++k) if (path[k] == pc) return 0;
        path[n] = pc;
        uint8_t op = rom->bytes[pc];
        if (op >= 0xd0 && op < 0xf0 && ++forks > 1) return 0;
        pc = after(pc, op);
        if (pc == head) return forks == 1 && n > 1 ? n + 1 : 0;
    }
    return 0;
}

static void write_back(FILE *fp, unsigned dirty) {
    for (unsigned d = 0; d < 16; ++d)
        if ((dirty >> d) & 1U)
            fprintf(fp,"  ram=(ram & ~(15ULL<<%u))|((uint64_t)m%u<<%u);\n",4*d,d,4*d);
}

static void flush_flags(FILE *fp, int deferred) {
    if (deferred < 0) return;
    fputs("  f=(~(lhs^rhs)&(lhs^sum)&8U)|((sum>>3)&2U)|((sum&15U)==0U)|((sum>>1)&4U);\n",fp);
}

static void emit_short_loop(FILE *fp, const Id4Rom *rom, uint8_t head, const uint8_t *path, unsigned length) {
    unsigned used = 0, dirty = 0;
    int deferred = -1, branch = -1;
    for (unsigned i = 0; i < length; ++i) {
        uint8_t ins = rom->bytes[path[i]];
        unsigned op = ins >> 4;
        if (op == 13 || op == 14) branch = (int)i;
        if ((op >= 1 && op <= 8) || op == 11) deferred = op <= 2 ? (int)i : -1;
        if (ins >= 0xb0 && ins < 0xd0) used |= 1U << (ins & 15);
        if ((ins >> 4) == 12) dirty |= 1U << (ins & 15);
    }
    fputs("  {\n",fp);
    for (unsigned d = 0; d < 16; ++d)
        if ((used >> d) & 1U)
            fprintf(fp,"  uint32_t m%u=(ram>>%u)&15;\n",d,4*d);
    if (deferred >= branch) deferred = -1;
    if (deferred >= 0) fputs("  uint32_t lhs,rhs,sum;\n",fp);
    fputs("  do {\n",fp);
    for (unsigned i = 0; i < length; ++i) {
        uint8_t ins = rom->bytes[path[i]];
        unsigned digit = ins & 15;
        fputs("  ID4_STEP();\n",fp);
        if ((int)i == deferred) {
            unsigned sub = (ins >> 4) == 2;
            fprintf(fp,"  lhs=r%u; rhs=r%u^%uU; sum=lhs+rhs+%uU; r%u=sum&15U;\n",
                    digit>>2,digit&3,sub*15,sub,digit>>2);
        } else if (ins < 0xb0) emit_op_body(fp,ins);
        else if (ins < 0xc0) fprintf(fp,"  r0=m%u; f=(f&10U)|(r0==0)|((r0&8)>>1);\n",digit);
        else if (ins < 0xd0) fprintf(fp,"  m%u=r0;\n",digit);
        else if (ins < 0xf0) {
            uint8_t side = branch_to(path[i],ins);
            const char *test = deferred < 0 ? (ins < 0xe0 ? "f & 1U" : "f & 2U")
                                            : (ins < 0xe0 ? "(sum&15U)==0" : "sum>=16U");
            fprintf(fp,"  if (%s) { cycles-=%uU;\n",test,i+1);
            flush_flags(fp,deferred);
            write_back(fp,dirty);
            fprintf(fp,"  if (cycles<=32) goto T_%u; goto F_%u; }\n",side,side);
        }
    }
    fprintf(fp,"  cycles-=%uU; __asm__ volatile(\"\" : \"+r\"(cycles));\n  } while (cycles>32);\n",length);
    flush_flags(fp,deferred);
    write_back(fp,dirty);
    fprintf(fp,"  goto T_%u;\n  }\n",head);
}

static unsigned arithmetic_bound(const Flow *g, const Id4Rom *rom, unsigned head) {
    unsigned cost[257] = {0}, arithmetic = 0;
    for (unsigned pc = 0; pc < 256; ++pc) {
        unsigned op = rom->bytes[pc] >> 4;
        if (g->region.used[pc] && (op == 1 || op == 2)) ++arithmetic;
    }
    if (!arithmetic) return 0;
    bool changed;
    do {
        changed = false;
        for (int pc = 255; pc >= 0; --pc) {
            if (!g->region.used[pc] || cost[pc]) continue;
            unsigned a = g->succ[pc][0], b = g->succ[pc][1];
            if ((a < 256 && !cost[a]) || (b < 256 && !cost[b])) continue;
            cost[pc] = 1 + (cost[a] > cost[b] ? cost[a] : cost[b]);
            changed = true;
        }
    } while (changed && !cost[head]);
    return cost[head];
}

static void emit_digit_op(FILE *fp, unsigned byte) {
    unsigned op = byte >> 4, arg = byte & 15, d = arg >> 2, b = arg & 3;
    if (op == 0 || op >= 13) return;
    if (op == 9) fprintf(fp, "    r0=%u;\n", arg);
    else if (op == 10) fprintf(fp, "    r%u=r%u;\n", d, b);
    else if (op == 12) fprintf(fp, "    m%u=r0;\n", arg);
    else {
        if (op < 3) {
            fprintf(fp, "    { unsigned a=r%u,b=r%u^%u,x=a+b+%u; r%u=x&15; c=x>>4; v=(~(a^b)&(a^x))&8; }\n",
                    d, b, op==2 ? 15U : 0U, op-1, d);
        } else if (op <= 5) {
            fprintf(fp, "    r%u %c= r%u;\n", d, "&|^"[op-3], b);
        } else if (op == 6) fprintf(fp, "    r%u ^= 15;\n", d);
        else if (op == 7) fprintf(fp, "    c=r%u>>3; r%u=(r%u<<1)&15;\n", d,d,d);
        else if (op == 8) fprintf(fp, "    c=r%u&1; r%u>>=1;\n", d,d);
        else {
            fprintf(fp, "    r0=m%u;\n", arg);
            d = 0;
        }
        fprintf(fp, "    z=(r%u==0); n=(r%u&8)>>1;\n",d,d);
    }
}

static void emit_arithmetic(FILE *fp, const Flow *g, const Id4Rom *rom, unsigned head, unsigned limit) {
    fprintf(fp, "static __attribute__((noinline,noclone)) uint64_t region_%u(Id4State *st, uint64_t cycles) {\n", head);
    fputs("  uint64_t ram=st->ram; unsigned z=st->flags&1, c=(st->flags>>1)&1, n=st->flags&4, v=st->flags&8;\n",fp);
    for (unsigned j = 0; j < 4; ++j) {
        int forced = g->region.entry.guard[j];
        if (forced < 0) fprintf(fp,"  unsigned r%u=(st->regs>>%u)&15;\n",j,4*j);
        else fprintf(fp,"  unsigned r%u=%d;\n",j,forced);
    }
    unsigned dirty = 0;
    for (unsigned i = 0; i < 16; ++i) fprintf(fp, "  unsigned m%u=(ram>>%u)&15;\n",i,4*i);
    for (unsigned pass = 2; pass; --pass) {
        char tag = pass == 2 ? 'B' : 'L';
        if (pass == 2) fprintf(fp, "  if (cycles >= %u)\n",2*limit);
        fprintf(fp,"  do {\n    unsigned spent=0; goto %c%u;\n",tag,head);
        for (unsigned pc = 0; pc < 256; ++pc) {
            if (!g->region.used[pc]) continue;
            unsigned byte = rom->bytes[pc], op = byte>>4;
            if (op == 12) dirty |= 1U << (byte & 15);
            fprintf(fp,"  %c%u: ++spent;\n",tag,pc);
            emit_digit_op(fp, byte);
            if (op == 13 || op == 14)
                fprintf(fp,"    if (%c) goto %c%u;\n",op==13 ? 'z' : 'c', tag, g->succ[pc][1]);
            fprintf(fp, "    goto %c%u;\n",tag,g->succ[pc][0]);
        }
        fprintf(fp,"  %c256: cycles-=spent; __asm__ volatile(\"\" : \"+r\"(cycles));\n",tag);
        fputs("#ifdef ID4_AUDIT\n    ++id4_dynamic_rounds; id4_dynamic_cycles+=spent;\n#endif\n",fp);
        fprintf(fp, "  } while (cycles >= %u);\n",limit*pass);
    }
    write_back(fp,dirty);
    fputs("  st->ram=ram; st->regs=r0|(r1<<4)|(r2<<8)|(r3<<12); st->flags=z|(c<<1)|n|v;\n  return cycles;\n}\n",fp);
}

static void plan_stream(FILE *fp, const Id4Rom *rom, Entry *plans, LoopGraph *graph) {
    bool load[256] = {false}, fork[256] = {false};
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc], op = rom->bytes[pc] >> 4;
        if (op == 11) load[group] = true;
        if (op == 13 || op == 14) fork[group] = true;
    }
    Flow *g = malloc(sizeof *g);
    if (!g) return;
    bool stream = false;
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc];
        if (graph->picked[group] || !graph->closed[group] || !load[group] || !fork[group]) continue;
        Wiring out;
        if (!compile_flow(g,rom,pc,&out)) continue;
        bool fixed = g->weight[1] > 0 && (unsigned)g->weight[1] == g->region.entry.length;
        for (unsigned j = INPUT_BASE; fixed && j < g->logic.next; ++j)
            if (g->weight[j]) fixed = false;
        if (fixed) {
            if (!emit_linear_exact(fp,pc,&g->region,&g->logic,&out)) continue;
            fprintf(fp,"const char id4_plan_%u[]=\"affine\";\n",pc);
        } else {
            if (stream || !emit_stream(fp,pc,g,&out,rom)) continue;
            stream = true;
        }
        plans[pc] = g->region.entry;
        graph->picked[group] = true;
    }
    free(g);
}

static void plan_weighted(FILE *fp, const Id4Rom *rom, Entry *plans, LoopGraph *graph) {
    bool cascade = false, stride = false, controller = false;
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc];
        if (!graph->leader[pc] || graph->picked[group]) continue;
        Controller c;
        const char *kind;
        if (!cascade && plan_cascade(fp,rom,pc,&plans[pc])) {
            cascade = true;
            kind = "cascade";
        } else if (!stride && plan_stride(fp,rom,pc,&plans[pc])) {
            stride = true;
            kind = "stride";
        } else if (!controller && controller_domain(&c,rom,pc) && c.bits < WS_LOG &&
                   plan_controller(fp,rom,pc,&plans[pc])) {
            controller = true;
            kind = "controller";
        } else continue;
        graph->picked[group] = true;
        fprintf(fp,"const char id4_plan_%u[]=\"%s\";\n",pc,kind);
    }
    plan_stream(fp,rom,plans,graph);
    if (controller) return;
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc];
        if (!graph->leader[pc] || graph->picked[group]) continue;
        Controller c;
        if (!controller_domain(&c,rom,pc) || c.bits < WS_LOG || !plan_controller(fp,rom,pc,&plans[pc])) continue;
        graph->picked[group] = true;
        fprintf(fp,"const char id4_plan_%u[]=\"controller\";\n",pc);
        break;
    }
}

static void plan_flows(FILE *fp, const Id4Rom *rom, Entry *plans, bool exact, LoopGraph *graph) {
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc];
        if (graph->picked[group]) continue;
        Carry pack;
        if (!certify_carry(&pack,rom,pc)) continue;
        plans[pc] = pack.entry;
        graph->picked[group] = true;
        emit_carry(fp,pc,&pack,exact);
        if (exact) fprintf(fp,"const char id4_plan_%u[]=\"packed\";\n",pc);
    }
    if (exact) plan_weighted(fp,rom,plans,graph);
    Flow *g = malloc(sizeof *g);
    if (!g) return;
    for (unsigned i = 0; i < graph->count; ++i) {
        unsigned pc = graph->order[i], group = graph->group[pc];
        if (graph->picked[group] || !graph->closed[group]) continue;
        uint8_t path[32];
        if (short_loop(rom, (uint8_t)pc, path)) continue;
        Wiring s;
        if (!compile_flow(g,rom,pc,&s)) continue;
        graph->picked[group] = true;
        plans[pc] = g->region.entry;
        unsigned limit = arithmetic_bound(g, rom, pc);
        if (limit) {
            plans[pc].length = limit;
            emit_arithmetic(fp, g, rom, pc, limit);
        } else emit_kernel(fp, pc, &g->region, &g->logic, &s, g);
    }
    free(g);
}

static bool compile_module(Id4JitModule *mod, const Id4Rom *rom, bool exact) {
    if (!mod || !rom) return false;
    memset(mod, 0, sizeof(*mod));
    double t0 = now_sec();

    char dir[] = "/tmp/hyper-id4-XXXXXX";
    if (!mkdtemp(dir)) return false;
    char c_path[256];
    snprintf(c_path, sizeof(c_path), "%s/rom.c", dir);
    snprintf(mod->so_path, sizeof(mod->so_path), "%s/rom.so", dir);
    FILE *fp = fopen(c_path, "w");
    if (!fp) {
        rmdir(dir);
        return false;
    }
    uint8_t is_target[256];
    memset(is_target, 0, sizeof(is_target));
    is_target[0] = 1;
    for (int pc = 0; pc < 256; pc++) {
        uint8_t op = (uint8_t)(rom->bytes[pc] >> 4);
        uint8_t x = (uint8_t)(rom->bytes[pc] & 0xFU);
        int rel = (x < 8U) ? (int)x : (int)x - 16;
        if (op >= 13 && op <= 15) {
            is_target[(pc + rel) & 255] = 1;
            is_target[(pc + 1) & 255] = 1;
        }
    }

    fprintf(fp,
        "#include <stdint.h>\n"
        "typedef struct { uint64_t ram; uint16_t regs; uint8_t pc; uint8_t flags; } Id4State;\n"
        "#ifdef ID4_AUDIT\nvolatile uint64_t id4_rounds, id4_region_cycles, id4_plain;\n"
        "#define ID4_STEP() (++id4_plain)\n#else\n#define ID4_STEP() ((void)0)\n#endif\n");
    if (exact) fputs("_Thread_local uint64_t id4_exact_rounds, id4_exact_cycles;\n"
                     "_Thread_local uint64_t id4_stride_edge_rounds, id4_stride_edge_cycles;\n"
                     "_Thread_local uint64_t id4_stream_probes,id4_stream_history;\n"
                     "_Atomic uint64_t id4_stream_bytes,id4_stream_build_ns;\n",fp);
    if (exact) stream_policy(fp);
    Entry *plans = calloc(256, sizeof *plans);
    bool candidates[256] = {false}, members[256] = {false};
    if (plans) {
        fputs("#ifdef ID4_AUDIT\nvolatile uint64_t id4_dynamic_rounds, id4_dynamic_cycles;\n#endif\n",fp);
        LoopGraph graph = plan_regions(fp,rom,plans,exact);
        plan_flows(fp,rom,plans,exact,&graph);
        for (unsigned i = 0; i < graph.count; ++i) {
            unsigned pc = graph.order[i];
            if (plans[pc].length) is_target[pc] = 1;
            if (graph.leader[pc] && !graph.picked[graph.group[pc]]) candidates[pc] = true;
        }
    }
    fputs("void id4_jit_exec(Id4State *st, uint64_t cycles) {\n",fp);
    if (exact) fputs("  id4_exact_rounds=id4_exact_cycles=0;\n  id4_stride_edge_rounds=id4_stride_edge_cycles=0;\n  id4_stream_probes=id4_stream_history=0;\n",fp);
    fprintf(fp,
        "  if (cycles == 0) return;\n"
        "  uint64_t ram = st->ram;\n"
        "  uint32_t r0 = st->regs & 15U;\n"
        "  uint32_t r1 = (st->regs >> 4) & 15U;\n"
        "  uint32_t r2 = (st->regs >> 8) & 15U;\n"
        "  uint32_t r3 = (st->regs >> 12) & 15U;\n"
        "  uint32_t f  = st->flags;\n"
        "  uint32_t pc = st->pc;\n"
        "  static const void * const fast_tab[256] = {\n");
    for (int i = 0; i < 256; i++) fprintf(fp, "    &&F_%d%s\n", i, (i < 255) ? "," : "");
    fprintf(fp, "  };\n  static const void * const tail_tab[256] = {\n");
    for (int i = 0; i < 256; i++) fprintf(fp, "    &&T_%d%s\n", i, (i < 255) ? "," : "");
    fprintf(fp, "  };\n  if (cycles > 32) goto *fast_tab[pc]; else goto *tail_tab[pc];\n");

    for (int pc = 0; pc < 256; pc++) {
        fprintf(fp, "F_%d:\n", pc);
        if (plans) emit_entry(fp, pc, &plans[pc]);
        if (plans && !plans[pc].length && candidates[pc] && !members[pc]) {
            uint8_t path[32];
            unsigned length = short_loop(rom, (uint8_t)pc, path);
            if (exact) {
                for (unsigned i = 1; i < length; ++i) {
                    if (plans[path[i]].length) length = 0;
                }
            }
            if (length) {
                for (unsigned i = 0; i < length; ++i) members[path[i]] = true;
                emit_short_loop(fp, rom, (uint8_t)pc, path, length);
                continue;
            }
        }
        int cur = pc;
        int cost = 0;
        while (cost < 16) {
            fputs("  ID4_STEP();\n", fp);
            uint8_t instr = rom->bytes[cur];
            uint8_t op = (uint8_t)(instr >> 4);
            uint8_t x = (uint8_t)(instr & 0xFU);
            int rel = (x < 8U) ? (int)x : (int)x - 16;
            int br_pc = (cur + rel) & 255;
            int next_pc = (cur + 1) & 255;

            if (op == 15) {
                cost++;
                cur = br_pc;
                if (cur == pc || is_target[cur]) {
                    fprintf(fp, "  cycles -= %dU; if (cycles <= 32U) goto T_%d; goto F_%d;\n", cost, cur, cur);
                    goto next_fast_pc;
                }
                continue;
            }
            if (op == 13 || op == 14) {
                cost++;
                const char *cond = (op == 13) ? "(f & 1U)" : "(f & 2U)";
                fprintf(fp,
                    "  cycles -= %dU;\n"
                    "  if (%s) { if (cycles <= 32U) goto T_%d; goto F_%d; }\n"
                    "  else    { if (cycles <= 32U) goto T_%d; goto F_%d; }\n",
                    cost, cond, br_pc, br_pc, next_pc, next_pc);
                goto next_fast_pc;
            }
            emit_op_body(fp, instr);
            cost++;
            cur = next_pc;
            if (is_target[cur]) {
                fprintf(fp, "  cycles -= %dU; if (cycles <= 32U) goto T_%d; goto F_%d;\n", cost, cur, cur);
                goto next_fast_pc;
            }
        }
        fprintf(fp, "  cycles -= %dU; if (cycles <= 32U) goto T_%d; goto F_%d;\n", cost, cur, cur);
    next_fast_pc:;
    }

    for (int pc = 0; pc < 256; pc++) {
        uint8_t instr = rom->bytes[pc];
        uint8_t op = (uint8_t)(instr >> 4);
        uint8_t x = (uint8_t)(instr & 0xFU);
        int next_pc = (pc + 1) & 255;
        int rel = (x < 8U) ? (int)x : (int)x - 16;
        int br_pc = (pc + rel) & 255;

        fprintf(fp, "T_%d:\n  ID4_STEP();\n", pc);
        if (op == 13) {
            fprintf(fp, "  if (--cycles == 0) { pc = (f & 1U) ? %dU : %dU; goto DONE; }\n", br_pc, next_pc);
            fprintf(fp, "  if (f & 1U) goto T_%d; else goto T_%d;\n", br_pc, next_pc);
        } else if (op == 14) {
            fprintf(fp, "  if (--cycles == 0) { pc = (f & 2U) ? %dU : %dU; goto DONE; }\n", br_pc, next_pc);
            fprintf(fp, "  if (f & 2U) goto T_%d; else goto T_%d;\n", br_pc, next_pc);
        } else if (op == 15) {
            fprintf(fp, "  if (--cycles == 0) { pc = %dU; goto DONE; }\n  goto T_%d;\n", br_pc, br_pc);
        } else {
            emit_op_body(fp, instr);
            fprintf(fp, "  if (--cycles == 0) { pc = %dU; goto DONE; }\n  goto T_%d;\n", next_pc, next_pc);
        }
    }

    fprintf(fp,
        "DONE:\n"
        "  st->ram = ram;\n"
        "  st->regs = (uint16_t)(r0 | (r1 << 4) | (r2 << 8) | (r3 << 12));\n"
        "  st->pc = (uint8_t)pc;\n"
        "  st->flags = (uint8_t)f;\n"
        "}\n");
    free(plans);
    bool ok = !ferror(fp);
    if (fclose(fp) != 0) ok = false;
    if (ok) {
        char cmd[768];
        snprintf(cmd, sizeof(cmd), "gcc -O3 -march=native -shared -fPIC %s%s -o %s", exact ? "-pthread " : "", c_path, mod->so_path);
        if (system(cmd) == 0) mod->dl_handle = dlopen(mod->so_path, RTLD_NOW | RTLD_LOCAL);
    }
    unlink(c_path);
    unlink(mod->so_path);
    rmdir(dir);
    if (!mod->dl_handle) return false;
    void *sym = dlsym(mod->dl_handle, "id4_jit_exec");
    memcpy(&mod->fn, &sym, sizeof(mod->fn));
    if (!mod->fn) {
        dlclose(mod->dl_handle);
        mod->dl_handle = NULL;
        return false;
    }
    mod->compile_s = now_sec() - t0;
    mod->ready = true;
    return true;
}

bool jit_compile_rom(Id4JitModule *mod, const Id4Rom *rom) {
    return compile_module(mod,rom,false);
}

bool jit_compile_exact(Id4JitModule *mod, const Id4Rom *rom) {
    return compile_module(mod,rom,true);
}

static uint64_t exact_counter(const Id4JitModule *mod, const char *name) {
    if (!mod || !mod->ready) return 0;
    uint64_t *value = dlsym(mod->dl_handle,name);
    return value ? *value : 0;
}

uint64_t jit_evaluated_cycles(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_exact_cycles");
}

uint64_t jit_evaluated_rounds(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_exact_rounds");
}

uint64_t jit_edge_rounds(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_stride_edge_rounds");
}

uint64_t jit_edge_cycles(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_stride_edge_cycles");
}

static uint64_t stream_counter(const Id4JitModule *mod, const char *name) {
    if (!mod || !mod->ready) return 0;
    _Atomic uint64_t *value = dlsym(mod->dl_handle,name);
    return value ? atomic_load(value) : 0;
}

uint64_t jit_stream_kind(const Id4JitModule *mod) {
    if (!jit_stream_bytes(mod)) return 0;
    return stream_counter(mod,"id4_stream_kind");
}

bool jit_expect_queries(Id4JitModule *mod, uint64_t queries) {
    if (!mod || !mod->ready || !queries) return false;
    _Atomic uint64_t *value = dlsym(mod->dl_handle,"id4_expected_queries");
    if (!value) return false;
    atomic_store(value,queries);
    return true;
}

uint64_t jit_stream_bytes(const Id4JitModule *mod) {
    return stream_counter(mod,"id4_stream_bytes");
}

uint64_t jit_stream_build_ns(const Id4JitModule *mod) {
    return stream_counter(mod,"id4_stream_build_ns");
}

uint64_t jit_stream_probes(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_stream_probes");
}

uint64_t jit_stream_history(const Id4JitModule *mod) {
    return exact_counter(mod,"id4_stream_history");
}

void jit_free(Id4JitModule *mod) {
    if (mod && mod->dl_handle) {
        dlclose(mod->dl_handle);
        mod->dl_handle = NULL;
        mod->fn = NULL;
        mod->ready = false;
    }
}
