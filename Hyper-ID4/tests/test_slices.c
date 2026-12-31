#include "../layer3/spacetime_cache.h"
#include <stdlib.h>
#include <stdio.h>
static uint64_t rng = 10;
static uint64_t draw(void) {rng ^= rng<<13; rng ^= rng>>7; rng ^= rng <<17; return rng;}
static int cross_rom(void) {
    SpacetimeCache cache;
    if (!stcache_init(&cache, 1024)) return 1;
    int failed = 0;
    for (uint8_t bit = 1; bit <= 2; bit++) {
        Id4Rom branch, nop;
        uint8_t op = bit == 1 ? 0xd2 : 0xe2;
        id4_rom_init(&branch, &op, 1);
        id4_rom_init(&nop, (const uint8_t[]){0}, 1);
        for (int i = 0; i < 2; ++i) {
            const Id4Rom *rom = i ? &nop : &branch;
            Id4State trace[5] = {0};
            for (int n = 0; n < 4; ++n) trace[n+1] = id4_step_rom(trace[n], rom);
            stcache_record_slice_trace(&cache, rom, trace, 2);
        }
        Id4State input = {.flags = bit}, out = {0};
        uint8_t k = 0;
        uint64_t before = cache.cycles_skipped;
        if (stcache_lookup_slice(&cache, branch.hash, input, 4, &out, &k)) {
            fprintf(stderr, "Mismatched flag dependency for %02x returned PC %u, expected PC 5\n", op, out.pc);
            failed = 1;
        }
        if (cache.cycles_skipped != before) failed = 1;
        if (!stcache_lookup_slice(&cache, nop.hash, input, 4, &out, &k) ||
            k != 2 || out.pc != 4 || out.flags != bit) failed = 1;
        Id4State trace[5] = {input};
        for (int n = 0; n < 4; ++n) trace[n+1] = id4_step_rom(trace[n], &branch);
        stcache_record_slice_trace(&cache, &branch, trace, 2);
        if (!stcache_lookup_slice(&cache, branch.hash, input, 4, &out, &k) ||
            k != 2 || trace[4].pc != 5 || !id4_state_eq(out, trace[4])) failed = 1;
    }
    stcache_free(&cache);
    return failed;
}

int main(void) {
    if (cross_rom()) return 1;
    puts("PASS cross-ROM zero and carry dependencies");
    SpacetimeCache cache;
    if(!stcache_init(&cache,1024)) return 1;
    unsigned long long hits=0, probes=0, mismatches=0, checks=0;
    for (unsigned int j=0;j<256;j++) {
        uint8_t bytes[256];
        for (int i=0;i<256;i++) bytes[i] = (uint8_t)draw();
        Id4Rom rom;
        id4_rom_init(&rom, bytes, sizeof bytes);
        memset(cache.pc_profiles,0,sizeof(cache.pc_profiles));
        memset(cache.slices,0,cache.slice_cap*sizeof(SliceEntry));
        for(unsigned int i=0;i<2048;i++) {
            Id4State states[257];
            states[0]=(Id4State){draw(),draw(),(uint8_t)(draw()&15),draw()&15};
            uint8_t k=2+(j%7);
            int steps=1<<k;
            for(int n=0;n<steps;n++) states[n+1]=id4_step_rom(states[n],&rom);
            stcache_record_slice_trace(&cache,&rom,states,k);
            PcSliceProfile prof=cache.pc_profiles[states[0].pc];
            for(int m=0;m<5;m++) {
                Id4State sample=states[0];
                if(m==0) {sample.ram=draw(); sample.regs=draw(); sample.flags=draw()&15;}
                if(m>0) {
                    sample.ram^=draw() & ~prof.ram_read_mask;
                    sample.regs^=draw() & ~prof.reg_read_mask;
                    if(!prof.flags_read) sample.flags = draw()&15;
                }
                Id4State got;
                uint8_t exponent;
                probes++;
                if(stcache_lookup_slice(&cache,rom.hash,sample,(uint64_t)steps,&got,&exponent)){
                    hits++;
                    Id4State ref=sample;
                    for(int n=0;n<(1<<exponent);n++) ref=id4_step_rom(ref,&rom);
                    checks += (1<<exponent);
                    if (!id4_state_eq(ref,got)) {
                        fprintf(stderr,"mismatch k=%d pc=%u\n",exponent,sample.pc);
                        mismatches++;
                        goto done;
                    }
                }
            }
        }
    }
    done:
    stcache_free(&cache);
    printf("probes=%llu hits=%llu reference_steps=%llu mismatch=%llu\n",probes,hits,checks,mismatches);
    return mismatches>0;
}
