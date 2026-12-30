import heapq

def directed(nodes,active):
    rows={n:set() for n in sorted(nodes)}
    cols={n:set() for n in rows}
    for a,b in active:
        if a in rows and b in rows and a!=b:
            rows[a].add(b)
            cols[b].add(a)
    def key(k):
        a,b=len(rows[k]),len(cols[k])
        return a*b,a+b,k
    queue=[key(k) for k in rows]
    heapq.heapify(queue)
    result=[]
    while rows:
        pending=heapq.heappop(queue)
        k=pending[2]
        if k not in rows or pending!=key(k):continue
        result.append(k)
        left=cols.pop(k)
        right=rows.pop(k)
        for j in left:
            rows[j].discard(k)
            rows[j].update(right)
            rows[j].discard(j)
        for j in right:
            cols[j].discard(k)
            cols[j].update(left)
            cols[j].discard(j)
        for j in left|right:heapq.heappush(queue,key(j))
    return result
