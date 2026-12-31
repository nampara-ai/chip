#include "../fabric.h"
#include <errno.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { LIMIT=86400, MAX_STAGES=12, MAX_ROUNDS=99, TICKS=24, END=15 };

static unsigned number(const char *text, unsigned lo, unsigned hi) {
    char *end = NULL;
    errno = 0;
    unsigned long v = strtoul(text,&end,10);
    if (errno || text == end || *end || v < lo || v > hi) exit(2);
    return (unsigned)v;
}

static Id4Rom program(void) {
    uint8_t bytes[256] = {0};
    for (unsigned pc = 0; pc < 256; pc += 32) {
        unsigned p = pc;
        bytes[p++] = 0xb6;
        bytes[p++] = 0x11;
        bytes[p++] = 0xe3;
        bytes[p++] = 0x23;
        bytes[p++] = 0xf3;
        bytes[p++] = 0x00;
        bytes[p++] = 0x00;
        bytes[p++] = 0xc4;
        bytes[p++] = 0xb0;
        bytes[p++] = 0x21;
        bytes[p++] = 0xc0;
        for (unsigned j = 1; j < 4; ++j) {
            bytes[p++] = 0xb0+j;
            bytes[p++] = 0xe3;
            bytes[p++] = 0x21;
            bytes[p++] = 0xf3;
            bytes[p++] = 0x22;
            bytes[p++] = 0x00;
            bytes[p++] = 0xc0+j;
        }
    }
    Id4Rom rom;
    id4_rom_init(&rom,bytes,sizeof bytes);
    return rom;
}

static int timeline(Fabric *f, const unsigned *seconds, unsigned n, unsigned rounds, unsigned cue) {
    unsigned index = 0, lap = 1;
    Id4Port p[2] = {
        {.state={.regs=16 | ((16-n)<<12),.ram=seconds[0] | ((16-n)<<24)}},
        {.state={.regs=16,.ram=cue | (END<<16)}}
    };
    uint64_t now = 0, native = 0, scalar = 0, exact = 0, folded = 0, routed = 0;
    while (index != END) {
        Receipt q;
        if (!fabric_run(f,p,2,LIMIT*TICKS-now,(cue ? cue : LIMIT)*TICKS,&q)) return 1;
        bool edge = p[0].hits != 0, pulse = p[1].hits != 0;
        if (!q.elapsed || !(edge || pulse) || q.elapsed%TICKS || q.saturated ||
            q.routed != (unsigned)edge || q.signals != (unsigned)edge+(unsigned)pulse) return 1;
        now += q.elapsed;
        native += q.native;
        scalar += q.scalar;
        exact += q.certified;
        folded += q.folded;
        routed += q.routed;
        unsigned next = edge ? id4_get_ram(p[1].state,4) : index;
        if (edge && next != (index+1)%n) return 1;
        if (edge && !next && lap == rounds) next = END;
        printf("%" PRIu64 " %u %u %u %u %u\n",now,index,lap,edge,pulse,next);
        if (pulse) p[1].state.ram = (p[1].state.ram & ~UINT64_C(65535)) | cue;
        if (edge && next != END) {
            if (next == 0) ++lap;
            p[0].state.ram = seconds[next] | ((16-n+next)<<24);
        }
        index = next;
    }
    printf("end %u %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 " %" PRIu64 "\n",
           TICKS,native,scalar,exact,folded,routed);
    return 0;
}

int main(int argc, char **argv) {
    if (argc == 2 && !strcmp(argv[1],"--rom")) {
        Id4Rom image = program();
        return fwrite(image.bytes,1,sizeof image.bytes,stdout) != sizeof image.bytes;
    }
    if (argc < 4 || argc > MAX_STAGES+3) return 2;
    unsigned n = argc-3, rounds = number(argv[1],1,MAX_ROUNDS), cue = number(argv[2],0,65535);
    unsigned seconds[MAX_STAGES], total = 0;
    for (unsigned i = 0; i < n; ++i) {
        seconds[i] = number(argv[i+3],1,65535);
        total += seconds[i];
    }
    if (total*rounds > LIMIT) return 2;
    Id4Rom rom = program();
    Id4Engine *e = engine_new(&rom,ENGINE_AUTO);
    if (!e) return 1;
    Id4Watch zero = {.op_mask=255,.op_value=0xc3,.mask.ram=65535};
    Device timers[] = {{e,&zero,1,1},{e,&zero,cue != 0,cue != 0}};
    Wire link = {.source=0,.target=1,.trigger=1,.field=SOURCE_RAM,.index=4,
                 .digit=4,.scale=1,.mode=WRITE_SET};
    Fabric *f = fabric_new(timers,2,&link,1,FABRIC_FOLD);
    int rc = f ? timeline(f,seconds,n,rounds,cue) : 1;
    fabric_free(f);
    engine_free(e);
    return rc;
}
