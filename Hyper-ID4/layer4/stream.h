#ifndef ID4_STREAM_H
#define ID4_STREAM_H

enum { WS_MAX = 32, WS_LOG = 13, WS_INPUTS = 10, WS_AUX = 6 };
typedef struct {
    unsigned field;
    uint32_t domain;
    uint64_t reset, value;
} StreamHold;

typedef struct {
    uint64_t core;
    uint32_t row[WS_MAX], inverse[WS_MAX], decode[WS_MAX];
    uint32_t taps, seed, domain;
    unsigned width, observer, limit, stride, n_hold;
    uint16_t cost[1U << WS_INPUTS];
    StreamHold hold[STATE_BITS];
} Stream;

static uint32_t stream_gather(uint64_t input, uint64_t mask) {
    unsigned n = 0;
    uint32_t x = 0;
    for (; mask; mask &= mask - 1, ++n)
        if (input & (mask & -mask)) x |= UINT32_C(1) << n;
    return x;
}

static uint64_t stream_expand(uint32_t x, uint64_t mask) {
    uint64_t bits = 0;
    for (; mask; mask &= mask - 1, x >>= 1)
        if (x & 1) bits |= mask & -mask;
    return bits;
}

static uint32_t stream_apply(const uint32_t *rows, unsigned n, uint32_t x) {
    uint32_t y = 0;
    for (unsigned i = 0; i < n; ++i)
        y |= (uint32_t)__builtin_parity(rows[i] & x) << i;
    return y;
}

static uint32_t stream_combine(const uint32_t *rows, uint32_t x) {
    uint32_t y = 0;
    for (; x; x &= x-1) y ^= rows[__builtin_ctz(x)];
    return y;
}

static bool stream_inverse(uint32_t *out, const uint32_t *rows, unsigned n) {
    uint32_t a[WS_MAX];
    for (unsigned i = 0; i < n; ++i) {
        a[i] = rows[i];
        out[i] = UINT32_C(1) << i;
    }
    for (unsigned j = 0; j < n; ++j) {
        uint32_t bit = UINT32_C(1) << j;
        unsigned i = j;
        while (i < n && !(a[i] & bit)) ++i;
        if (i == n) return false;
        uint32_t v = a[i]; a[i] = a[j]; a[j] = v;
        v = out[i]; out[i] = out[j]; out[j] = v;
        for (i = 0; i < n; ++i) if (i != j && (a[i] & bit)) {
            a[i] ^= a[j]; out[i] ^= out[j];
        }
    }
    return true;
}

static uint32_t stream_advance(const Stream *s, uint32_t distance) {
    uint32_t x = s->seed, a[WS_MAX], b[WS_MAX];
    memcpy(a,s->row,sizeof a);
    for (; distance; distance >>= 1) {
        if (distance & 1) x = stream_apply(a,s->width,x);
        for (unsigned j = 0; j < s->width; ++j) b[j] = stream_combine(a,a[j]);
        memcpy(a,b,s->width*sizeof *b);
    }
    return x;
}

static bool stream_orbit(Stream *s) {
    if (!stream_inverse(s->inverse,s->row,s->width)) return false;
    uint32_t period = UINT32_MAX >> (32-s->width);
    if (stream_advance(s,period) != s->seed) return false;
    uint32_t f = period;
    for (uint32_t p = 2; p <= f/p; ++p) if (!(f%p)) {
        if (stream_advance(s,period/p) == s->seed) return false;
        do f /= p; while (!(f%p));
    }
    if (f > 1 && stream_advance(s,period/f) == s->seed) return false;
    unsigned best = UINT32_MAX;
    for (unsigned j = 0; j < s->width; ++j) {
        uint32_t u = UINT32_C(1) << j, basis[WS_MAX], decode[WS_MAX];
        for (unsigned k = 0; k < s->width; ++k) {
            basis[k] = u;
            u = stream_combine(s->row,u);
        }
        if (!stream_inverse(decode,basis,s->width)) return false;
        unsigned score = 0;
        for (uint32_t m = s->domain; m; m &= m-1)
            score += __builtin_popcount(decode[__builtin_ctz(m)]);
        if (score >= best) continue;
        best = score;
        s->observer = j;
        s->taps = stream_combine(decode,u);
        memcpy(s->decode,decode,s->width*sizeof *decode);
    }
    return (s->taps & 1U) != 0;
}

static void stream_eval(const Logic *l, uint8_t *v, uint64_t ram, int extra) {
    v[0] = 0; v[1] = 1;
    for (int i = 0; i < STATE_BITS; ++i)
        v[INPUT_BASE+i] = i == extra || (i < RAM_BITS && ((ram >> i)&1));
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        const Gate *g = l->g+i;
        unsigned a = v[g->a], b = v[g->b];
        v[i] = g->op == '&' ? a & b : g->op == '|' ? a | b : a ^ b;
    }
}

static bool stream_hold(Stream *s, const Logic *l, Wire w, unsigned field, uint64_t inputs) {
    unsigned n = __builtin_popcountll(inputs);
    if (n > WS_AUX) return false;
    uint64_t reset = 0, value = 0;
    uint8_t v[MAX_GATES];
    for (unsigned i = 0; i < (1U << n); ++i) {
        uint64_t ram = stream_expand(i,inputs);
        stream_eval(l,v,ram,-1);
        unsigned a = v[w];
        stream_eval(l,v,ram,(int)field);
        unsigned b = v[w];
        if (a > b) return false;
        if (a == b) reset |= UINT64_C(1) << i;
        if (a) value |= UINT64_C(1) << i;
    }
    if (!reset || reset == (UINT64_MAX >> (64-(1U<<n)))) return true;
    bool cube=false;
    for (unsigned i=0;i<n;++i) for (unsigned j=0;j<=i;++j) {
        unsigned mask=(1U<<i)|(1U<<j);
        for (unsigned bits=0;bits<=mask;++bits) {
            if (bits&~mask) continue;
            bool all=true;
            for (unsigned k=0;k<(1U<<n);++k)
                if ((k&mask)==bits && !((reset>>k)&1)) all=false;
            cube |= all;
        }
    }
    if (!cube || s->n_hold>=64) return false;
    s->hold[s->n_hold++] = (StreamHold){field,stream_gather(inputs,s->core),reset,value};
    return true;
}

static bool stream_extract(Stream *s, const Flow *g, const Wiring *out, const Id4Rom *rom, unsigned head) {
    const Logic *l = &g->logic;
    if (l->overflow || !g->region.entry.length) return false;
    uint64_t ram[MAX_GATES]={0}, form[MAX_GATES]={0}, need=0;
    uint32_t high[MAX_GATES]={0};
    bool nonlinear[MAX_GATES]={false}, bias[MAX_GATES]={false};
    bias[1] = true;
    for (int j = 0; j < RAM_BITS; ++j) ram[INPUT_BASE+j] = form[INPUT_BASE+j] = UINT64_C(1)<<j;
    for (int j = RAM_BITS; j < STATE_BITS; ++j) high[INPUT_BASE+j] = 1U<<(j-RAM_BITS);
    for (unsigned i = FIRST_GATE; i < l->next; ++i) {
        Gate t=l->g[i];
        ram[i]=ram[t.a]|ram[t.b];
        high[i]=high[t.a]|high[t.b];
        nonlinear[i]=nonlinear[t.a] || nonlinear[t.b] || t.op!='^';
        bias[i]=bias[t.a]^bias[t.b];
        form[i]=form[t.a]^form[t.b];
    }
    for (unsigned k = 0; k < 4; ++k) {
        int v=g->region.entry.guard[k];
        if (v<0) continue;
        for (unsigned j=0;j<4;++j)
            if (out->bit[REG_BASE+4*k+j] != ((v>>j)&1)) return false;
    }
    for (unsigned i=INPUT_BASE;i<l->next;++i) if (g->weight[i]) {
        if (high[i]) return false;
        need |= ram[i];
    }
    unsigned bits=__builtin_popcountll(need);
    if (!bits || bits>WS_INPUTS) return false;
    s->core=need;
    for (uint64_t work=need;work;) {
        Wire w=out->bit[__builtin_ctzll(work)];
        work &= work-1;
        if (nonlinear[w] || bias[w] || high[w]) return false;
        work |= form[w] & ~s->core;
        s->core |= form[w];
    }
    s->width=__builtin_popcountll(s->core);
    if (!s->width || s->width>WS_MAX) return false;
    s->domain=stream_gather(need,s->core);
    unsigned index=0;
    for (unsigned j=0;j<STATE_BITS;++j) {
        Wire w=out->bit[j];
        if (j<RAM_BITS && ((s->core>>j)&1)) {
            s->row[index++]=stream_gather(form[w],s->core);
            continue;
        }
        if (w==INPUT_BASE+j) continue;
        uint64_t bit=j<RAM_BITS ? UINT64_C(1)<<j : 0;
        uint32_t reg=j<RAM_BITS ? 0 : 1U<<(j-RAM_BITS);
        if ((ram[w]&~(s->core|bit)) || (high[w]&~reg)) return false;
        if (((ram[w]&bit) || (high[w]&reg)) && !stream_hold(s,l,w,j,ram[w]&s->core)) return false;
    }
    s->limit=g->region.entry.length;
    for (unsigned x=0;x<(1U<<bits);++x) {
        uint8_t v[MAX_GATES];
        stream_eval(l,v,stream_expand(x,need),-1);
        int price=0;
        for (unsigned i=1;i<l->next;i++) price+=g->weight[i]*v[i];
        if (price<=0 || (unsigned)price>s->limit) return false;
        s->cost[x]=(uint16_t)price;
        s->stride+=(unsigned)price<<(WS_LOG-bits);
    }
    Id4State start={0};
    for (unsigned i=0;i<256 && start.pc!=head;++i) start=id4_step_rom(start,rom);
    s->seed=stream_gather(start.ram,s->core);
    return true;
}

static bool stream_certify(Stream *s, const Flow *g, const Wiring *out, const Id4Rom *rom, unsigned head) {
    if (!stream_extract(s,g,out,rom,head) || s->width<WS_LOG) return false;
    if (!s->seed) s->seed=1;
    return stream_orbit(s);
}

#include "stream_emit.h"

#endif
