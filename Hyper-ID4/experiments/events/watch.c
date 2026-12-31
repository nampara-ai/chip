#include "events.h"
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

static void usage(void) {
    fputs("usage: watch ROM CLOCKS ACTIONS START [WATCH ...]\n"
          "CLOCKS and ACTIONS are decimal. START is reset or hex PC,REGS,FLAGS,RAM.\n"
          "Each WATCH is OP,PC,REGS,FLAGS,RAM. Use hex VALUE, VALUE/MASK or * for a field.\n",stderr);
    exit(2);
}

static uint64_t number(const char **src, unsigned base, uint64_t bound) {
    const char *p = *src;
    uint64_t value = 0;
    for (;;) {
        unsigned d;
        if (*p >= '0' && *p <= '9') d = *p-'0';
        else if (*p >= 'a' && *p <= 'f') d = *p-'a'+10;
        else if (*p >= 'A' && *p <= 'F') d = *p-'A'+10;
        else break;
        if (d >= base || d > bound || value > (bound-d)/base) usage();
        value = value*base+d;
        ++p;
    }
    if (p == *src) usage();
    *src = p;
    return value;
}

static uint64_t decimal(const char *s) {
    uint64_t x = number(&s,10,UINT64_MAX);
    if (*s) usage();
    return x;
}

static Id4Watch parse(const char *s, bool start) {
    const uint64_t bounds[] = {255,255,65535,15,UINT64_MAX};
    uint64_t x[5] = {0}, m[5] = {0};
    for (unsigned i = start; i < 5; ++i) {
        if (!start && *s == '*') ++s;
        else {
            x[i] = number(&s,16,bounds[i]);
            m[i] = bounds[i];
            if (!start && *s == '/') {
                ++s;
                m[i] = number(&s,16,bounds[i]);
            }
        }
        if (*s != (i == 4 ? 0 : ',')) usage();
        if (i < 4) ++s;
    }
    return (Id4Watch){{m[4],m[2],m[1],m[3]},{x[4],x[2],x[1],x[3]},m[0],x[0]};
}

int main(int argc, char **argv) {
    if (argc < 5 || argc > 69) usage();
    uint64_t limit = decimal(argv[2]), actions = decimal(argv[3]);
    Id4State start = strcmp(argv[4],"reset") ? parse(argv[4],true).value : id4_state_zero();
    Id4Watch watches[64];
    for (int i = 5; i < argc; ++i) watches[i-5] = parse(argv[i],false);
    FILE *fp = fopen(argv[1],"rb");
    if (!fp) {
        perror(argv[1]);
        return 2;
    }
    uint8_t data[257];
    size_t length = fread(data,1,sizeof data,fp);
    bool failed = ferror(fp);
    if (fclose(fp) || failed || !length || length > 256) {
        fputs("Expected a ROM of 1 to 256 bytes.\n",stderr);
        return 2;
    }
    Id4Rom rom;
    id4_rom_init(&rom,data,length);
    Id4Events *p = id4_events_new(&rom,watches,argc-5,0);
    if (!p) return 3;
    Id4EventInfo info = id4_events_info(p);
    Id4Run r = id4_until_bounded(p,start,limit,actions);
    id4_events_free(p);
    const char *status = r.hits ? "event" : r.elapsed == limit ? "deadline" : "paused";
    printf("%s elapsed=%" PRIu64 " hits=%016" PRIx64 " state=%02x,%04x,%x,%016" PRIx64
           " blocks=%" PRIu64 " certified=%" PRIu64 " scalar=%" PRIu64 " levels=%u bytes=%zu\n",
           status,r.elapsed,r.hits,(unsigned)r.state.pc,(unsigned)r.state.regs,(unsigned)r.state.flags,
           r.state.ram,r.blocks,r.certified,r.scalar,info.levels,info.bytes);
    return 0;
}
