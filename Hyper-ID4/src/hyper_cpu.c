#define _POSIX_C_SOURCE 200809L
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <ctype.h>
#include <errno.h>

#include "../include/id4_state.h"
#include "../layer1/oracle.h"
#include "../layer2/verifier.h"
#include "../layer3/spacetime_cache.h"
#include "../layer4/jit_compiler.h"

static double now_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static int hex_nibble(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static size_t parse_hex(const char *s, uint8_t *out, size_t max_len) {
    size_t n = 0;
    int hi = -1;
    for (; *s; s++) {
        int v = hex_nibble(*s);
        if (isspace((unsigned char)*s)) continue;
        if (v < 0 || n == max_len) return 0;
        if (hi < 0) {
            hi = v;
        } else {
            out[n++] = (uint8_t)((hi << 4) | v);
            hi = -1;
        }
    }
    return hi < 0 ? n : 0;
}

static size_t read_rom_file(const char *path, uint8_t *out, size_t max_len) {
    FILE *fp = (strcmp(path, "-") == 0) ? stdin : fopen(path, "rb");
    if (!fp) return 0;
    size_t n = fread(out, 1, max_len, fp);
    if ((n == max_len && fgetc(fp) != EOF) || ferror(fp)) n = 0;
    if (fp != stdin) fclose(fp);
    return n;
}

static void feed_hashlife(SpacetimeCache *cache, const Id4Rom *rom, const Id4State *states, uint32_t count) {
    for (uint32_t i = 0; i < count; i++) {
        stcache_insert(cache, rom->hash, states[i], 0, states[i + 1]);
        for (uint8_t k = 0; k < 24; k++) {
            if (!stcache_try_compose(cache, rom->hash, states[i], k)) break;
        }
    }
    for (uint32_t i = 0; i + 4 <= count; i++) {
        if (i == 0 || states[i].pc < states[i - 1].pc) {
            if (i + 16 <= count) stcache_record_slice_trace(cache, rom, &states[i], 4);
            else if (i + 8 <= count) stcache_record_slice_trace(cache, rom, &states[i], 3);
            else stcache_record_slice_trace(cache, rom, &states[i], 2);
        }
    }
}

static void seed_hashlife_from_cycle(SpacetimeCache *cache, const Id4Rom *rom, Id4State entry, uint64_t period) {
    if (period == 0 || period > 65536) return;
    Id4State *ring = (Id4State *)malloc((size_t)period * sizeof(Id4State));
    if (!ring) return;
    Id4State cur = entry;
    for (uint64_t i = 0; i < period; i++) {
        ring[i] = cur;
        cur = id4_step_rom(cur, rom);
    }
    for (uint8_t k = 1; k <= 50; k++) {
        uint64_t step_mod = (1ULL << k) % period;
        stcache_insert(cache, rom->hash, entry, k, ring[step_mod]);
    }
    free(ring);
}

static bool check_jit(const Id4Rom *rom, Id4JitFn fn, Id4State start) {
    static const uint32_t stops[] = {1, 15, 16, 31, 32, 33, 47, 64, 65, 127, 256, 4097};
    Id4State ref = start;
    uint32_t t = 0;
    for (size_t i = 0; i < sizeof stops / sizeof *stops; i++) {
        while (t < stops[i]) {
            ref = id4_step_rom(ref, rom);
            t++;
        }
        Id4State trial = start;
        fn(&trial, t);
        if (!id4_state_eq(ref, trial)) return false;
    }
    return true;
}

typedef struct {
    uint64_t cycles;
    uint32_t spec_k;
    const char *cache_path;
    bool baseline, jit_only, exact, disable_cycle, disable_cache, disable_affine, enable_jit;
} Config;

static int run(const Id4Rom *image, const Config *cfg, Id4JitModule *module, unsigned run_id, unsigned remaining) {
    double start_time = now_sec();
    const Id4Rom rom = *image;
    const uint64_t target_cycles = cfg->cycles;
    const bool disable_cache = cfg->disable_cache;
    const bool disable_cycle = cfg->disable_cycle;
    const bool disable_affine = cfg->disable_affine;
    const bool hyper = !cfg->baseline && !cfg->jit_only;
    SpacetimeCache cache = {0};
    TimeSkipOracle oracle = {0};
    VerifierStats vstats = {0};
    Id4State pred[257];
    Id4State cur = id4_state_zero();
    uint64_t rounds = 0, edges = 0, edge_cycles = 0;
    uint64_t done = 0, evaluated = 0, jit_cycles = 0, spec_cycles = 0;
    double compile_s = 0, verify_s = 0, jit_s = 0;
    bool loaded = false;
    if (hyper) {
        if (!disable_cache && !stcache_init(&cache, 1U << 18)) return 1;
        if (cfg->cache_path) loaded = stcache_load(&cache, cfg->cache_path);
        if (!oracle_init(&oracle)) goto failed;
    }
    if (cfg->baseline) {
        while (done < target_cycles) {
            cur = id4_step_rom(cur, &rom);
            done++;
        }
    }

    while (done < target_cycles) {
        uint64_t rem = target_cycles - done;

        if (!disable_cache && rem >= 2) {
            Id4State jumped_state;
            uint8_t k_hit = 0;
            if (stcache_lookup_max(&cache, rom.hash, cur, rem, &jumped_state, &k_hit)) {
                Id4State prev_cur = cur;
                cur = jumped_state;
                done += (1ULL << k_hit);
                stcache_try_compose(&cache, rom.hash, prev_cur, k_hit);
                continue;
            }
            if (stcache_lookup_slice(&cache, rom.hash, cur, rem, &jumped_state, &k_hit)) {
                cur = jumped_state;
                done += (1ULL << k_hit);
                continue;
            }
        }

        if (!disable_cycle) {
            uint64_t period = 0;
            if (oracle_observe_and_check_cycle(&oracle, cur, done, &period)) {
                if (rem >= period) {
                    Id4State next_state;
                    uint64_t jumped = 0;
                    if (verifier_certify_and_jump_cycle(&rom, cur, period, rem, &next_state, &jumped, &vstats)) {
                        if (!disable_cache) seed_hashlife_from_cycle(&cache, &rom, cur, period);
                        cur = next_state;
                        done += jumped;
                        continue;
                    }
                }
            }
        }

        if (cfg->jit_only || (cfg->enable_jit && done >= 4096 && rem >= 500000)) {
            if (!module->ready) {
                bool ready = cfg->exact ? jit_compile_exact(module, &rom) : jit_compile_rom(module, &rom);
                if (!ready) {
                    fprintf(stderr, "JIT compilation failed\n");
                    goto failed;
                }
                compile_s = module->compile_s;
            }
            double t = now_sec();
            if (!check_jit(&rom, module->fn, cur)) {
                fprintf(stderr, "JIT state check failed\n");
                goto failed;
            }
            verify_s = now_sec() - t;
            if (cfg->exact && !jit_expect_queries(module,remaining)) goto failed;
            t = now_sec();
            module->fn(&cur, rem);
            jit_s = now_sec() - t;
            if (cfg->exact) {
                evaluated = jit_evaluated_cycles(module);
                rounds = jit_evaluated_rounds(module);
                edges = jit_edge_rounds(module);
                edge_cycles = jit_edge_cycles(module);
                if (evaluated > rem || rounds > evaluated || edges > rounds || edges > edge_cycles ||
                    edge_cycles > evaluated || rounds-edges > evaluated-edge_cycles ||
                    (!edges && edge_cycles) || ((rounds == edges) != (evaluated == edge_cycles))) goto failed;
            }
            jit_cycles = rem - evaluated;
            done += rem;
            continue;
        }

        if (!disable_affine && rem >= 8) {
            uint64_t loop_len = 0;
            uint8_t reg_idx = 0, delta = 0;
            if (oracle_check_affine_loop(&oracle, cur, done, &loop_len, &reg_idx, &delta)) {
                Id4State next_state;
                uint64_t jumped = 0;
                if (verifier_certify_and_jump_affine(&rom, cur, loop_len, reg_idx, delta, rem,
                                                     &next_state, &jumped, &vstats)) {
                    cur = next_state;
                    done += jumped;
                    continue;
                }
            }
        }

        uint32_t k = (rem < cfg->spec_k) ? (uint32_t)rem : cfg->spec_k;
        pred[0] = cur;
        oracle_predict_batch(&oracle, &rom, pred, k);
        SpecVerifyResult vr = verifier_check_speculative_batch(&rom, pred, k, &vstats);

        if (vr.all_matched) {
            if (!disable_cache) feed_hashlife(&cache, &rom, pred, k);
            for (uint32_t i = 1; i < k; i++) {
                if (!disable_cycle) {
                    uint64_t dummy_p = 0;
                    oracle_observe_and_check_cycle(&oracle, pred[i], done + i, &dummy_p);
                }
            }
        } else {
            uint32_t exact_prefix = vr.first_miss_idx;
            if (!disable_cache && exact_prefix > 0) {
                feed_hashlife(&cache, &rom, pred, exact_prefix);
            }
            if (!disable_cache) {
                stcache_insert(&cache, rom.hash, vr.miss_input, 0, vr.miss_actual);
                for (uint8_t lv = 0; lv < 20; lv++) {
                    if (!stcache_try_compose(&cache, rom.hash, vr.miss_input, lv)) break;
                }
            }
            oracle_learn_transition(&oracle, &rom, vr.miss_input, vr.miss_actual);
        }

        cur = vr.final_state;
        done += vr.committed_cycles;
        spec_cycles += vr.committed_cycles;
    }

    if (cfg->cache_path && !stcache_save(&cache, cfg->cache_path)) {
        fprintf(stderr, "Cannot save cache\n");
        goto failed;
    }
    double dt = now_sec() - start_time;
    double eff = !cfg->exact && dt > 0 ? (double)target_cycles / dt / 1e9 : 0;
    double hit_rate = vstats.path_b_predictions_total ?
        100.0 * (double)vstats.path_b_predictions_hit / (double)vstats.path_b_predictions_total : 0;
    uint64_t skipped = evaluated + vstats.path_a_cycles_jumped + vstats.path_a_affine_cycles_jumped + cache.cycles_skipped;
    uint64_t scalar = cfg->baseline ? done : vstats.path_a_tail_cycles;
    if (target_cycles != scalar + jit_cycles + spec_cycles + skipped) {
        fprintf(stderr, "Cycle accounting mismatch\n");
        goto failed;
    }
    printf("{\"mode\":\"%s\",\"run\":%u,\"cycles\":%" PRIu64 ",\"pc\":%u,\"registers\":%u,\"flags\":%u,"
           "\"ram\":\"%016" PRIx64 "\",\"wall_s\":%.9f,\"compile_s\":%.9f,\"verify_s\":%.9f,\"jit_s\":%.9f,"
           "\"eff_ghz\":%.9f,\"speedup_vs_3ghz\":%.9f,\"cache_loaded\":%s,"
           "\"skipped_cycles\":%" PRIu64 ",\"scalar_cycles\":%" PRIu64 ",\"spec_committed\":%" PRIu64 ","
           "\"l3_hits\":%" PRIu64 ",\"l3_probe_hits\":%" PRIu64 ",\"l3_slice_hits\":%" PRIu64 ","
           "\"l3_compositions\":%" PRIu64 ",\"l3_cycles_skipped\":%" PRIu64 ",\"l3_max_k\":%u,"
           "\"l2_cycle_certs\":%" PRIu64 ",\"l2_cycle_jumped\":%" PRIu64 ",\"l2_proof_cycles\":%" PRIu64 ","
           "\"l2_affine_certs\":%" PRIu64 ",\"l2_affine_jumped\":%" PRIu64 ","
           "\"l2_avx512_chunks\":%" PRIu64 ",\"l2_spec_batches\":%" PRIu64 ","
           "\"l2_spec_hit_pct\":%.2f,\"l2_rollbacks\":%" PRIu64 ",\"l1_online_updates\":%" PRIu64 ","
           "\"l4_exact_rounds\":%" PRIu64 ",\"l4_edge_rounds\":%" PRIu64 ",\"l4_edge_cycles\":%" PRIu64 ","
           "\"l4_stream_bytes\":%" PRIu64 ",\"l4_stream_build_ns\":%" PRIu64 ","
           "\"l4_stream_probes\":%" PRIu64 ",\"l4_stream_history\":%" PRIu64 ","
           "\"l4_jit_cycles\":%" PRIu64 "}\n",
           cfg->baseline ? "baseline" : cfg->exact ? "exact_state" : cfg->jit_only ? "jit_native" : "hyper_v3",
           run_id, target_cycles, cur.pc, cur.regs, cur.flags, cur.ram, dt, compile_s, verify_s, jit_s,
           eff, eff/3, loaded ? "true" : "false", skipped, scalar, spec_cycles,
           cache.dispatch_hits, cache.hits, cache.slice_hits, cache.compositions, cache.cycles_skipped, cache.max_k_seen,
           vstats.path_a_cycle_certs_verified, vstats.path_a_cycles_jumped, vstats.path_a_proof_cycles,
           vstats.path_a_affine_certs_verified, vstats.path_a_affine_cycles_jumped,
           vstats.path_b_avx512_chunks, vstats.path_b_batches, hit_rate, vstats.path_b_rollbacks,
           oracle.online_updates, rounds, edges, edge_cycles,
           jit_stream_bytes(module), jit_stream_build_ns(module),
           jit_stream_probes(module), jit_stream_history(module), jit_cycles);
    oracle_free(&oracle);
    stcache_free(&cache);
    return 0;
failed:
    oracle_free(&oracle);
    stcache_free(&cache);
    return 1;
}

static uint64_t number(const char *s, uint64_t max) {
    if (!isdigit((unsigned char)*s)) return 0;
    char *end;
    errno = 0;
    uint64_t n = strtoull(s, &end, 10);
    return (errno || *end || n > max) ? 0 : n;
}

int main(int argc, char **argv) {
    Config cfg = {.spec_k = 64, .enable_jit = true};
    unsigned runs = 1;
    const char *file = NULL, *hex = NULL;
    for (int i = 1; i < argc; i++) {
        const char *arg = argv[i];
        if (!strcmp(arg, "--rom") && i+1 < argc) file = argv[++i];
        else if (!strcmp(arg, "--hex") && i+1 < argc) hex = argv[++i];
        else if (!strcmp(arg, "--cycles") && i+1 < argc) cfg.cycles = number(argv[++i], UINT64_MAX);
        else if (!strcmp(arg, "--repeat") && i+1 < argc) runs = (unsigned)number(argv[++i], 10000);
        else if (!strcmp(arg, "--spec-k") && i+1 < argc) cfg.spec_k = (uint32_t)number(argv[++i], 256);
        else if (!strcmp(arg, "--cache") && i+1 < argc) cfg.cache_path = argv[++i];
        else if (!strcmp(arg, "--no-cycle")) cfg.disable_cycle = true;
        else if (!strcmp(arg, "--no-cache")) cfg.disable_cache = true;
        else if (!strcmp(arg, "--no-affine")) cfg.disable_affine = true;
        else if (!strcmp(arg, "--no-skip")) cfg.disable_cache = cfg.disable_cycle = cfg.disable_affine = true;
        else if (!strcmp(arg, "--no-jit")) cfg.enable_jit = false;
        else if (!strcmp(arg, "--jit-only")) cfg.jit_only = true;
        else if (!strcmp(arg, "--exact")) cfg.exact = true;
        else if (!strcmp(arg, "--baseline")) cfg.baseline = true;
        else goto usage;
    }
    if ((!file == !hex) || !cfg.cycles || !runs || !cfg.spec_k ||
        (cfg.jit_only && (!cfg.enable_jit || cfg.baseline)) ||
        (cfg.cache_path && (cfg.disable_cache || cfg.jit_only || cfg.baseline))) goto usage;
    if (cfg.exact) {
        if (cfg.jit_only || !cfg.enable_jit || cfg.baseline || cfg.cache_path ||
            cfg.disable_cycle || cfg.disable_affine || cfg.disable_cache) goto usage;
        cfg.jit_only = true;
    }
    if (cfg.jit_only) cfg.disable_cycle = cfg.disable_cache = cfg.disable_affine = true;
    uint8_t raw[256];
    size_t len = hex ? parse_hex(hex, raw, sizeof raw) : read_rom_file(file, raw, sizeof raw);
    if (!len) goto usage;
    Id4Rom rom;
    id4_rom_init(&rom, raw, len);
    Id4JitModule module = {0};
    int status = 0;
    for (unsigned i = 1; i <= runs && !status; i++) {
        status = run(&rom, &cfg, &module, i, runs+1-i);
        fflush(stdout);
    }
    jit_free(&module);
    return status;
usage:
    fprintf(stderr, "Usage: hyper_cpu (--rom FILE | --hex HEX) --cycles N [--repeat R] "
            "[--baseline|--jit-only|--exact|--no-jit] [--cache FILE] [--spec-k 1..256] "
            "[--no-skip|--no-cycle|--no-affine|--no-cache]\n");
    return 2;
}
