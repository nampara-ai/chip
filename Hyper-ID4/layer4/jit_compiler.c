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

bool jit_compile_rom(Id4JitModule *mod, const Id4Rom *rom) {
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
    Entry *plans = calloc(256, sizeof *plans);
    if (plans) plan_regions(fp, rom, plans);
    fprintf(fp,
        "void id4_jit_exec(Id4State *st, uint64_t cycles) {\n"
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
        snprintf(cmd, sizeof(cmd), "gcc -O3 -march=native -shared -fPIC %s -o %s", c_path, mod->so_path);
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

void jit_free(Id4JitModule *mod) {
    if (mod && mod->dl_handle) {
        dlclose(mod->dl_handle);
        mod->dl_handle = NULL;
        mod->fn = NULL;
        mod->ready = false;
    }
}
