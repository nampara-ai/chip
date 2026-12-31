import hashlib
import json
from collections import Counter
from pathlib import Path
import random
import subprocess
import sys

LAB = Path(__file__).resolve().parent
sys.path.insert(0, str(LAB.parents[2]/"reference/ID4-3G/verify"))
from id4 import CPU, pack


def require(value, *context):
    if not value:
        raise ValueError(context)


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def unpack(value, digits):
    return [value >> (4*i) & 15 for i in range(digits)]


def machine(start):
    cpu = CPU()
    cpu.pc, cpu.flags = start["pc"], start["flags"]
    cpu.r = unpack(start["regs"], 4)
    cpu.ram = start["ram"].copy()
    return cpu


def snapshot(c):
    return dict(pc=c.pc, flags=c.flags, regs=pack(c.r), ram=c.ram.copy())


def matches(cpu, op, w):
    for digit, mask, value in w.get("ram", []):
        if cpu.ram[digit] & mask != value & mask:
            return False
    for key, (mask, value) in ((k, v) for k, v in w.items() if k != "ram"):
        x = pack(cpu.r) if key == "regs" else op if key == "op" else getattr(cpu, key)
        if x & mask != value & mask:
            return False
    return True


def deliver(cpus, wires, raw, count, stats):
    cells = {}
    for i, wire in enumerate(wires):
        a = wire["source"]
        selected = raw[a] & int(wire["trigger"])
        if not selected:
            continue
        count[i] += 1
        c = cpus[a]
        field = wire["field"]
        values = dict(reg=c.r, flags=[c.flags], pc=unpack(c.pc, 2), ram=c.ram)
        value = values[field][wire["index"]]
        dst = wire["target"], wire["digit"]
        payload = (value*wire["scale"] + wire["bias"]) % 16
        cells.setdefault(dst, []).append((wire["mode"], payload))
        stats["multi_bit_transfer"] += selected.bit_count() > 1
        stats[field+"_transfer"] += 1
    for (i, digit), incoming in cells.items():
        assigns = [x for op, x in incoming if op == "set"]
        value = assigns[-1] if assigns else cpus[i].ram[digit]
        for op, x in incoming:
            if op == "xor":
                value ^= x
        cpus[i].ram[digit] = (value+sum(x for op, x in incoming if op == "add")) % 16
        stats["set_conflicts"] += len(assigns)>1
        stats["mixed_writes"] += len(set(op for op, _ in incoming)) == 3


def reference(devices, wires, states, limit, stats):
    cpus = [machine(s) for s in states]
    masks = [int(d["publish"]) for d in devices]
    roms = [bytes(d["rom"]).ljust(256,b"\0") for d in devices]
    watches = [d["watches"] for d in devices]
    count = [0]*len(wires)
    visible = [0]*len(cpus)
    now = 0
    while now < limit and not any(visible):
        now += 1
        raw = []
        for i, c in enumerate(cpus):
            before = c.pc
            op = roms[i][before]
            c.step(op)
            stats["pc_wraps"] += abs(before-c.pc)>128
            stats["branches"] += 208<=op<240
            raw.append(sum(1<<j for j, w in enumerate(watches[i]) if matches(c, op, w)))
            visible[i] = raw[-1] & masks[i]
        deliver(cpus, wires, raw, count, stats)
    stats["queries"] += 1
    stats["steps"] += now*len(cpus)
    stats["messages"] += sum(count)
    stats["quiet_with_transfers"] += not any(visible) and bool(sum(count))
    stats["public"] += any(visible)
    stats["on_deadline"] += now==limit and any(visible)
    stats["simultaneous_devices"] += sum(map(bool,visible))>1
    stats["bit_63_with_tie"] += any((x>>63) and x.bit_count()>1 for x in visible)
    stats["zero"] += limit==0
    return dict(states=[snapshot(c) for c in cpus], hits=list(map(str, visible)), elapsed=now, counts=count)


def wire(a, b, mask, digit, mode, field, index, scale, bias):
    return dict(source=a,target=b,trigger=str(mask),digit=digit,mode=mode,field=field,
                index=index,scale=scale,bias=bias)


def random_wire(rng, a, b, trigger=None, digit=None, mode=None):
    key, width = rng.choice([("ram",16), ("reg",4), ("pc",2), ("flags",1)])
    return wire(a,b,trigger or rng.choice([1,2,3,4,8,7,1<<63,(1<<64)-1]),
                rng.randrange(16) if digit is None else digit, mode or rng.choice(["set","xor","add"]),
                key,rng.randrange(width),rng.randint(-128,127),rng.randint(-128,127))


def generator(rng, i):
    n = rng.randint(3,7)
    image, initial = [], []
    for j in range(n):
        start = 254 if j==0 else rng.choice([0,252,rng.randrange(256)])
        digit = rng.randrange(16)
        code = [rng.randrange(256) for _ in range(256)]
        op = rng.choice([17,33,49,65,81,96,112,128])
        body = [176+digit,op,192+digit,rng.choice((210,226)),rng.randrange(16,144)]
        if i%4 == 0:
            body.extend([rng.choice((210,226)),rng.randrange(16,144)])
        body.append(256-len(body))
        if j<2 or i%3:
            for k, val in enumerate(body):
                code[(start+k)%256] = val
        if j==n-1 and i%5==0:
            start = 0
            code = [rng.randrange(256) for _ in range(rng.randrange(1,40))]
        anchor = dict(op=[240,192])
        watch = [anchor,dict(op=[255,192+digit],pc=[255,(start+3)%256]),
                 dict(op=[240,192],regs=[61440,40960]),
                 dict(pc=[rng.randrange(256),rng.randrange(256)],flags=[rng.randrange(16),rng.randrange(16)],
                      op=[rng.randrange(256),rng.randrange(256)],regs=[rng.randrange(65536),rng.randrange(65536)],
                      ram=[[d,rng.randrange(16),rng.randrange(16)] for d in rng.sample(range(16),3)])]
        if i%8==0 and j<2:
            watch.extend([dict(op=[255,47],pc=[255,start])]*59 + [anchor])
        if j==n-1 and i%6==0:
            watch = []
        if j==n-1 and i%6==1:
            watch.append({})
        image.append(dict(rom=code,watches=watch,publish="0"))
        initial.append(dict(pc=start, flags=rng.randrange(16), regs=rng.randrange(4096),
                            ram=[rng.randrange(16) for _ in range(16)]))
    edges = [random_wire(rng,j%2,0,3,15,op) for j,op in enumerate(("xor","set","add","set"))]
    edges.extend(random_wire(rng,rng.randrange(n),rng.randrange(n)) for _ in range(2*n))
    return image, initial, edges


def draw(rng, stats):
    for i in range(64):
        devices, initial, edges = generator(rng,i)
        states = initial
        for phase in range(3):
            wired = edges if phase != 2 else [dict(w,target=(w["target"]+1)%len(devices)) for w in reversed(edges)]
            board = []
            for j,d in enumerate(devices):
                publish = ((1<<64)-1 if j<2 else 0, 0, 4 if j<2 else rng.choice([0,8,12]))[phase]
                board.append(dict(d,publish=str(publish)))
            cases, wants = [], []
            for k, limit in enumerate(((3,1,6,13,0), (0,47,33,163,11), (64,31,64,128,55,96,192,96))[phase]):
                if k:
                    at = rng.randrange(len(states))
                    states = [dict(s,ram=s["ram"].copy()) for s in states]
                    s = states[at]
                    s["ram"][rng.randrange(16)] ^= rng.randrange(1,16)
                    s["flags"] ^= rng.randrange(1,16)
                    s["regs"] ^= rng.randrange(1,4096)
                    stats["interventions"] += 1
                if phase==2:
                    states = [dict(s,regs=(s["regs"]&4095) | (40960 if j<2 and k in (1,2,4,5) else 0)) for j,s in enumerate(states)]
                cases.append(dict(states=states,limit=limit))
                answer = reference(board,wired,states,limit,stats)
                if phase==0 and k==0:
                    require(answer["elapsed"]==3 and all(map(int,answer["hits"][:2])), i)
                wants.append(answer)
                states = answer["states"]
            yield dict(devices=board,wires=wired,queries=cases,modes=["auto","dense","sparse"]), wants


def mixed(rng, stats):
    for i in range(4):
        board, states = [], []
        for j in range(3):
            rom = [240]*256
            rom[1], rom[2] = 145, 195
            watches = [{}, dict(regs=[15,10]),
                       dict(op=[255,145],regs=[15,6]),
                       dict(op=[255,195],regs=[15,7],ram=[[3,15,8]]),
                       dict(op=[255,145],pc=[255,1])]
            board.append(dict(rom=rom,watches=watches,publish="2"))
            states.append(dict(pc=rng.randrange(3,256),regs=0,ram=[rng.randrange(16) for _ in range(16)],flags=0))
        edges = [wire(0,1,1,1,"add","ram",0,3,0),
                 wire(1,0,1,0,"add","ram",0,0,1),
                 wire(0,2,1,7,"xor","pc",1,16,-32),
                 wire(2,1,1,3,"add","flags",0,-16,16),
                 wire(2,0,2,0,"set","pc",0,1,0),
                 wire(2,1,4,6,"set","reg",2,1,0),
                 wire(2,1,8,5,"xor","reg",3,1,0),
                 wire(2,0,16,4,"add","reg",0,1,0)]
        cases, wants = [], []
        for active in (2,None,None,0,0,None,2,2,None):
            states = [dict(s,regs=10 if j==active else 0) for j,s in enumerate(states)]
            horizon = (1<<13)+rng.randrange(32)
            cases.append(dict(states=states,limit=horizon))
            answer = reference(board,edges,states,horizon,stats)
            require(answer["elapsed"]==(horizon if active is None else 1))
            wants.append(answer)
            states = answer["states"]
        yield dict(devices=board,wires=edges,queries=cases,modes=["auto","dense","sparse"],groups=2), wants


def distant(rng, stats):
    for i in range(12):
        a, b, d, m = rng.randrange(-127,128,2), rng.randrange(-128,128), rng.randrange(-127,128,2), rng.randrange(-128,128)
        x, y, z = (rng.randrange(16) for _ in range(3))
        phase = 15 if i%2==0 else rng.randrange(16)
        devices, states = [], []
        for base in (x,y,z):
            pc = rng.randrange(256)
            code = [rng.randrange(256) for _ in range(256)]
            code[pc] = 240
            devices.append(dict(rom=code,watches=[{}],publish="0"))
            states.append(dict(pc=pc,regs=rng.randrange(65536),flags=rng.randrange(16),
                               ram=[base]+[rng.randrange(16) for _ in range(15)]))
        devices[1]["watches"].append(dict(ram=[[0,15,(y+d*phase)%16]]))
        edges = [wire(1,0,1,0,"add","ram",0,a,b),
                 wire(1,1,3,0,"add","ram",0,0,d),
                 wire(1,2,2,0,"add","ram",0,0,m)]
        cases, wants = [], []
        for t in [1024, (1<<32)-1, (1<<32)+1, (1<<48)-1, 1<<48, (1<<47)+rng.getrandbits(45)]:
            pulse = (t+15-phase)//16
            nxt = [dict(s,ram=s["ram"].copy()) for s in states]
            nxt[0]["ram"][0] = (x+a*(t*y+d*t*(t-1)//2)+b*t)%16
            nxt[1]["ram"][0] = (y+d*t)%16
            nxt[2]["ram"][0] = (z+m*pulse)%16
            expected = dict(states=nxt, hits=["0"]*3, elapsed=t, counts=[t,t,pulse])
            if t==1024:
                require(reference(devices,edges,states,t,stats)==expected, "recurrence", i)
            cases.append(dict(states=states,limit=t,preflight=t==1024))
            wants.append(expected)
        yield dict(devices=devices,wires=edges,queries=cases,modes=["sparse"]), wants


def validate(row, want, mode):
    for k,v in want.items():
        require(row[k] == v, k, row[k], v)
    require(row["chosen"] in ("sparse","dense") and (mode=="auto" or row["chosen"]==mode), row)
    for k in ("elapsed","steps","folded","replays"):
        require(type(row[k]) is int and row[k]>=0, k)
    require(all(type(x) is int and 0<=x<=row["elapsed"] for x in row["counts"]))
    size = len(row["states"])*row["elapsed"]
    require(row["folded"]<=size and row["steps"]+row["folded"]>=size)
    require(row["replays"] or row["steps"]+row["folded"]==size)


def controls(row, want, mode):
    damage = [dict(row,elapsed=row["elapsed"]-1),dict(row,hits=["0"]*len(row["hits"])),
              dict(row,steps=0,folded=0),dict(row,chosen="unknown")]
    for key in ("pc","regs","flags","ram"):
        p = [s.copy() for s in row["states"]]
        if key=="ram":
            p[0][key] = [p[0][key][0]^1]+p[0][key][1:]
        else:
            p[0][key] ^= 1
        damage.append(dict(row,states=p))
    counts = row["counts"].copy()
    counts[0] -= 1
    counts[1] += 1
    damage.append(dict(row,counts=counts))
    hits = row["hits"].copy()
    hits[0] = str(int(hits[0])^(1<<63))
    damage.append(dict(row,hits=hits))
    for bad in damage:
        try:
            validate(bad,want,mode)
        except ValueError:
            continue
        raise ValueError("corrupt result accepted")
    return len(damage)


def campaign(seed):
    require(len(seed)==64 and len(bytes.fromhex(seed))==32)
    rng = random.Random(int(seed,16))
    stats, arithmetic = Counter(), Counter()
    workloads = list(draw(rng,stats))
    changing = Counter()
    workloads.extend(mixed(rng,changing))
    cases = len(workloads)
    workloads.extend(distant(rng,arithmetic))
    inputs, answers = zip(*workloads)
    payload = encode(inputs)
    output = subprocess.check_output(["node",LAB/"run.js"],input=payload,timeout=100)
    results = json.loads(output)
    checked, audit = Counter(), Counter()
    for i,(spec, expected, runs) in enumerate(zip(inputs,answers,results,strict=True)):
        require(set(runs)==set(spec["modes"]))
        for mode, rows in runs.items():
            for k,(row, want) in enumerate(zip(rows,expected,strict=True)):
                try:
                    validate(row,want,mode)
                except ValueError as e:
                    raise ValueError((i,mode,k)) from e
                if i<192 and i%3==0 and k==0:
                    audit["rejected"] += controls(row,want,mode)
                part = "changing_" if spec.get("groups") else "network_" if i<cases else "distant_"
                checked[part+mode] += 1
                if mode=="sparse":
                    for key in ("steps","folded","replays"):
                        checked[part+key] += row[key]
                if i>=cases:
                    require(row["folded"] and row["steps"]<=3072)
    require(checked["changing_replays"] and checked["changing_folded"])
    for key in ("pc_wraps","branches","bit_63_with_tie","mixed_writes","quiet_with_transfers",
                "messages","public","on_deadline","multi_bit_transfer","set_conflicts"):
        require(stats[key],key)
    return dict(seed=seed, inputs_sha256=hashlib.sha256(payload).hexdigest(),
                answers_sha256=hashlib.sha256(encode(answers)).hexdigest(),
                synchronous=stats, changing=changing, recurrence_preflight=arithmetic, checked=checked, controls=audit)


if __name__=="__main__":
    if len(sys.argv)!=2:
        raise SystemExit("campaign.py HEX_SEED")
    print(json.dumps(campaign(sys.argv[1]),indent=2,sort_keys=True))
