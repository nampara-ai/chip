#include "map.h"
#include <stdlib.h>

struct Id4Partition {
    size_t width, *position;
    Id4Unit root, *leaves, *groups;
    Id4Link *links;
};

typedef struct {
    size_t parent, size, group, start, cursor, links;
} Vertex;

static size_t find(Vertex *v, size_t i) {
    while (v[i].parent != i) {
        v[i].parent = v[v[i].parent].parent;
        i = v[i].parent;
    }
    return i;
}

static void join(Vertex *v, size_t i, size_t j) {
    size_t a = find(v,i), b = find(v,j);
    if (a == b) return;
    if (v[a].size < v[b].size) {
        size_t t = a;
        a = b;
        b = t;
    }
    v[b].parent = a;
    v[a].size += v[b].size;
}

void id4_partition_free(Id4Partition *p) {
    if (!p) return;
    free(p->groups);
    free(p->leaves);
    free(p->position);
    free(p->links);
    free(p);
}

size_t id4_partition_count(const Id4Partition *p) {
    return p ? p->root.arity : 0;
}

Id4Partition *id4_partition_new(const Id4Unit *flat, bool fold) {
    if (!flat || flat->runtime || flat->count || !flat->arity || !flat->children ||
        (flat->routes && !flat->links)) return NULL;
    size_t n = flat->arity;
    if (n > SIZE_MAX/sizeof(Vertex) || n > SIZE_MAX/sizeof(Id4Unit) ||
        n > SIZE_MAX/sizeof(Id4Port) || flat->routes > SIZE_MAX/sizeof(Id4Link)) return NULL;
    Id4Partition *p = calloc(1,sizeof *p);
    if (!p) return NULL;
    Vertex *v = calloc(n,sizeof *v);
    p->width = n;
    p->leaves = malloc(n*sizeof(Id4Unit));
    p->groups = calloc(n,sizeof(Id4Unit));
    p->position = malloc(n*sizeof(size_t));
    p->links = flat->routes ? malloc(flat->routes*sizeof(Id4Link)) : NULL;
    if (!v || !p->leaves || !p->groups || !p->position || (flat->routes && !p->links)) goto fail;
    for (size_t i = 0; i < n; ++i) {
        const Id4Unit *u = flat->children+i;
        if (!u->runtime || u->fold || u->arity || u->routes || u->count > 64 ||
            (u->count && !u->watch)) goto fail;
        for (size_t j = 0; j < u->count; ++j) if (u->watch[j].mask.flags > 15) goto fail;
        v[i].parent = i;
        v[i].size = 1;
    }
    for (size_t i = 0; i < flat->routes; ++i) {
        Id4Link l = flat->links[i];
        if (l.source >= n || l.target >= n || !l.trigger || l.digit > 15) goto fail;
        if (l.trigger & ~flat->forward) join(v,l.source,l.target);
    }
    for (size_t i = 0; i < flat->routes; ++i) {
        Id4Link l = flat->links[i];
        size_t a = find(v,l.source);
        if (a == find(v,l.target)) ++v[a].links;
    }
    size_t start = 0, edge = 0;
    p->root.children = p->groups;
    p->root.forward = flat->forward;
    for (size_t i = 0; i < n; ++i) if (v[i].parent == i) {
        v[i].group = p->root.arity++;
        v[i].start = start;
        p->groups[v[i].group] = (Id4Unit){.arity=v[i].size,.children=p->leaves+start,
            .links=v[i].links ? p->links+edge : NULL,.forward=flat->forward,.fold=fold};
        start += v[i].size;
        size_t edges = v[i].links;
        v[i].links = edge;
        edge += edges;
    }
    for (size_t i = 0; i < n; ++i) {
        size_t a = find(v,i);
        size_t pos = v[a].start+v[a].cursor++;
        p->leaves[pos] = flat->children[i];
        p->position[i] = pos;
    }
    p->root.links = p->links ? p->links+edge : NULL;
    for (size_t i = 0; i < flat->routes; ++i) {
        Id4Link l = flat->links[i];
        size_t a = find(v,l.source), b = find(v,l.target);
        l.source = p->position[l.source];
        l.target = p->position[l.target];
        if (a == b) {
            l.source -= v[a].start;
            l.target -= v[a].start;
            p->links[v[a].links++] = l;
            ++p->groups[v[a].group].routes;
        } else {
            p->links[edge++] = l;
            ++p->root.routes;
        }
    }
    free(v);
    return p;
fail:
    free(v);
    id4_partition_free(p);
    return NULL;
}

bool id4_partition_until(const Id4Partition *p, Id4Port *ports, size_t count,
                         uint64_t limit, uint64_t window, Id4TreeRun *result) {
    if (!p || !ports || count != p->width || !window || !result) return false;
    Id4Port *scratch = malloc(count*sizeof *scratch);
    if (!scratch) return false;
    for (size_t i = 0; i < count; ++i) scratch[p->position[i]] = ports[i];
    bool ok = id4_tree_until(&p->root,scratch,count,limit,window,result);
    if (ok) for (size_t i = 0; i < count; ++i) ports[i] = scratch[p->position[i]];
    free(scratch);
    return ok;
}
