#include "tree.h"
#include <stdlib.h>

enum { MAX_GROUPS = 32 };

typedef struct {
    uint64_t elapsed, routes, queries, folded;
} Span;

typedef struct {
    const Id4Unit *unit;
    size_t first, width, end;
    Span span;
} Node;

typedef struct {
    Node *nodes;
    Id4Port *ports;
    size_t stride, checkpoints;
    uint64_t window;
    Id4TreeRun work;
} Tree;

typedef struct {
    size_t nodes, leaves, depth;
    bool folding;
} Layout;

static bool layout(const Id4Unit *u, size_t count, size_t depth, Layout *out, Node *nodes) {
    if (depth > MAX_GROUPS || out->nodes == SIZE_MAX || out->leaves >= count) return false;
    size_t i = out->nodes++, first = out->leaves;
    if (u->runtime) {
        if (u->fold || u->arity || u->routes || u->count > 64 || (u->count && !u->watch)) return false;
        for (size_t k = 0; k < u->count; ++k) if (u->watch[k].mask.flags > 15) return false;
        ++out->leaves;
        if (depth > out->depth) out->depth = depth;
    } else {
        if (u->fold) out->folding = true;
        if (u->count || !u->arity || u->arity > count-first || !u->children ||
            u->arity > SIZE_MAX/sizeof(Id4Unit) || u->routes > SIZE_MAX/sizeof(Id4Link) ||
            (u->routes && !u->links)) return false;
        for (size_t k = 0; k < u->arity; ++k)
            if (!layout(&u->children[k],count,depth+1,out,nodes)) return false;
        size_t n = out->leaves-first;
        for (size_t k = 0; k < u->routes; ++k) {
            const Id4Link *l = &u->links[k];
            if (l->source >= n || l->target >= n || l->digit >= 16 || !l->trigger) return false;
        }
    }
    if (nodes) nodes[i] = (Node){.unit=u,.first=first,.width=out->leaves-first,.end=out->nodes};
    return true;
}

static void charge(Tree *t, uint64_t *counter, uint64_t amount) {
    if (UINT64_MAX-*counter < amount) {
        t->work.saturated = true;
        *counter = UINT64_MAX;
    } else *counter += amount;
}

static void multiply_add(Tree *t, uint64_t *counter, uint64_t unit, uint64_t n) {
    if (n && unit > UINT64_MAX/n) {
        t->work.saturated = true;
        *counter = UINT64_MAX;
    } else charge(t,counter,unit*n);
}

static bool equal_states(const Id4Port *a, const Id4Port *b, size_t n) {
    for (size_t i = 0; i < n; ++i) if (!id4_state_eq(a[i].state,b[i].state)) return false;
    return true;
}

static bool execute(Tree *t, size_t pos, size_t depth, uint64_t limit) {
    Node *n = &t->nodes[pos];
    const Id4Unit *u = n->unit;
    Id4Port *ports = t->ports+n->first;
    Span run = {0};
    if (u->runtime) {
        Id4Run q;
        if (!id4_query(u->runtime,u->watch,u->count,ports->state,limit,UINT64_MAX,1,&q) ||
            !q.elapsed || q.elapsed > limit || (!q.hits && q.elapsed < limit)) return false;
        charge(t,&t->work.queries,1);
        charge(t,&t->work.scalar,q.scalar);
        charge(t,&t->work.certified,q.certified);
        *ports = (Id4Port){q.state,q.hits};
        n->span = (Span){.elapsed=q.elapsed,.queries=1};
        return true;
    }
    Id4Port *saved = t->ports + (depth+1)*t->stride;
    uint64_t mark = 0, routed = 0, width = 1, distance = 0;
    Id4Port *checkpoint = NULL;
    if (u->fold) {
        checkpoint = t->ports+(t->checkpoints+depth)*t->stride+n->first;
        memcpy(checkpoint,ports,n->width*sizeof *ports);
    }
    while (run.elapsed < limit) {
        uint64_t dt = limit-run.elapsed;
        if (dt > t->window) dt = t->window;
        charge(t,&t->work.windows,1);
        memcpy(saved+n->first,ports,n->width*sizeof *ports);
        for (size_t k = pos+1; k < n->end; k = t->nodes[k].end) {
            if (!execute(t,k,depth+1,dt)) return false;
            dt = t->nodes[k].span.elapsed;
        }
        for (size_t k = pos+1; k < n->end; k = t->nodes[k].end) {
            Node *child = t->nodes+k;
            if (child->span.elapsed > dt) {
                charge(t,&t->work.replays,1);
                memcpy(t->ports+child->first,saved+child->first,child->width*sizeof *ports);
                if (!execute(t,k,depth+1,dt) || child->span.elapsed != dt) return false;
            }
            charge(t,&run.routes,child->span.routes);
            charge(t,&run.queries,child->span.queries);
            charge(t,&run.folded,child->span.folded);
        }
        for (size_t k = 0; k < u->routes; ++k) {
            const Id4Link *l = &u->links[k];
            if (!(ports[l->source].hits & l->trigger)) continue;
            Id4State *dst = &ports[l->target].state;
            uint8_t next = (uint8_t)(id4_get_ram(*dst,l->digit)+l->delta);
            dst->ram = id4_set_ram(dst->ram,l->digit,next);
            charge(t,&run.routes,1);
        }
        run.elapsed += dt;
        uint64_t outgoing = 0;
        for (size_t i = 0; i < n->width; ++i)
            outgoing |= (ports[i].hits &= u->forward);
        if (outgoing) break;
        if (!checkpoint) continue;
        if (equal_states(checkpoint,ports,n->width)) {
            uint64_t period = run.elapsed-mark;
            uint64_t repetitions = (limit-run.elapsed)/period;
            if (repetitions) {
                uint64_t jump = period*repetitions;
                multiply_add(t,&run.routes,run.routes-routed,repetitions);
                multiply_add(t,&run.folded,jump,n->width);
                run.elapsed += jump;
                charge(t,&t->work.folds,1);
            }
            checkpoint = NULL;
        } else if (++distance == width) {
            memcpy(checkpoint,ports,n->width*sizeof *ports);
            mark = run.elapsed;
            routed = run.routes;
            distance = 0;
            width = width > UINT64_MAX/2 ? UINT64_MAX : 2*width;
        }
    }
    n->span = run;
    return true;
}

bool id4_tree_until(const Id4Unit *root, Id4Port *ports, size_t count, uint64_t limit,
                    uint64_t window, Id4TreeRun *result) {
    if (!root || !ports || !count || count > SIZE_MAX/sizeof *ports || !window || !result) return false;
    Layout shape = {0};
    if (!layout(root,count,0,&shape,NULL) || shape.leaves != count ||
        shape.nodes > SIZE_MAX/sizeof(Node)) return false;
    size_t layers = shape.depth+1+(shape.folding ? shape.depth : 0);
    if (count > SIZE_MAX/sizeof *ports/layers) return false;
    for (size_t i = 0; i < count; ++i)
        if (ports[i].state.flags > 15) return false;
    if (!limit) {
        for (size_t i = 0; i < count; ++i) ports[i].hits = 0;
        *result = (Id4TreeRun){0};
        return true;
    }
    Tree t = {.stride=count,.checkpoints=shape.depth+1,.window=window};
    t.nodes = malloc(shape.nodes*sizeof *t.nodes);
    t.ports = malloc(layers*count*sizeof *ports);
    Layout scratch = {0};
    bool ok = t.nodes && t.ports && layout(root,count,0,&scratch,t.nodes);
    if (ok) {
        memcpy(t.ports,ports,count*sizeof *ports);
        ok = execute(&t,0,0,limit);
    }
    if (ok) {
        memcpy(ports,t.ports,count*sizeof *ports);
        t.work.elapsed = t.nodes[0].span.elapsed;
        t.work.routes = t.nodes[0].span.routes;
        t.work.folded = t.nodes[0].span.folded;
        t.work.committed_queries = t.nodes[0].span.queries;
        for (size_t i = 0; i < count; ++i)
            if (ports[i].hits) charge(&t,&t.work.signals,1);
        *result = t.work;
    }
    free(t.nodes);
    free(t.ports);
    return ok;
}
