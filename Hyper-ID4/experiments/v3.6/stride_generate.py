import json
from pathlib import Path
import random

from freeze import verify, PIN, sha

HERE = Path(__file__).resolve().parent
CONFIG = (
    (8, (4, 7), "mask", "High-digit XOR, guarded mask and additive bins"),
    (8, (6, 4), "shl", "Summed digits, shift carry and a variable bin increment"),
    (7, (3, 6, 4), "carry", "Three inputs with mixed OR and XOR and an arithmetic carry"),
    (6, (2, 3), "borrow", "Subtractive predicate with two signed bin changes"),
    (5, (1, 4), "variable", "Driver-selected magnitude for the increment"),
    (3, (0, 1, 2), "one", "OR of every digit, one exceptional event per period"),
    (2, (0, 1), "and", "Sparse bit predicate in a short walk"),
    (8, (0, 7), "fine", "Fine classifier cuts across the memory limit"),
    (6, (4, 5), "wrong", "Wrong arithmetic on one intermediate carry arm"),
    (7, (4, 6), "even", "Even lowest increment"),
    (6, (3, 5), "unknown", "Stride uses a register with no reset constant"),
    (6, (3, 5), "flags", "Entry timing depends on live carry"),
    (6, (4, 5), "spill", "A path updates two auxiliary cells"),
    (6, (2, 3), "xor", "Non-additive XOR update on a bin"),
    (6, (3, 4), "feedback", "Bin data fed back to an increment register"),
    (6, (2, 4), "last", "Classifier timing depends on the final word carry"),
)


class Build:
    def __init__(self, prefix, spacing):
        self.image = bytearray(prefix)
        self.head = self.rail = len(prefix)
        self.spacing = spacing
        self.labels = {}
        self.patches = []
        self.ops = 0

    def add(self, byte, label=None, target=None):
        if self.ops and self.ops % self.spacing == 0:
            self.image.append(0xf2)
            back = self.rail - len(self.image)
            if not -8 <= back <= -1:
                raise ValueError("rail range")
            self.rail = len(self.image)
            self.image.append(0xf0 | (back & 15))
        if label is not None:
            self.labels[label] = len(self.image)
        if target == "return":
            byte |= (self.rail-len(self.image)) & 15
        elif target is not None:
            self.patches.append((len(self.image), target))
        self.image.append(byte)
        self.ops += 1

    def finish(self):
        for pc, label in self.patches:
            offset = self.labels[label]-pc
            if not -8 <= offset <= 7:
                raise ValueError("branch range")
            self.image[pc] |= offset & 15
        if len(self.image)>256:
            raise ValueError("length")
        return self.image.hex()


def create(rng, index, digits, inputs, mode, description):
    slots = rng.sample(range(16), digits+3)
    word, bins = slots[:digits], slots[digits:]
    low, high, tmp = rng.sample(range(1,4),3)
    k = rng.randrange(1,14,2)
    prefix = [rng.randrange(16) for _ in range(rng.randrange(5))]
    prefix.extend([0x90+k, 0xa0+4*low+(tmp if mode=="unknown" else 0),
                   0x91+k, 0xa0+4*high])
    build = Build(prefix, rng.choice((5,6)))
    ins = build.add
    if mode == "flags":
        ins(0xe0,target="load")
        ins(rng.randrange(16))
    ins(0x92+k,label="load")
    ins(0xa0+4*tmp)
    ins(0xb0+word[0])
    ins(0x10+(high if mode=="even" else low))
    ins(0xc0+word[0])
    addends=[k+(mode=="even")]
    for j,slot in enumerate(word[1:],1):
        alt = rng.randrange(2)
        addends.append(k+alt)
        ins(0xb0+slot)
        ins(0xe0,target=f"carry{j}")
        for _ in range(rng.randrange(2)):
            ins(rng.randrange(16))
        ins(0x10+(low,high)[alt])
        ins(0xf0,target=f"store{j}")
        pad = rng.randrange(3)
        for i in range(pad):
            ins(rng.randrange(16),label=f"carry{j}" if not i else None)
        chosen = (high,tmp)[alt]
        if mode=="wrong" and j==digits//2:
            chosen = (low,high)[alt]
        ins(0x10+chosen,label=None if pad else f"carry{j}")
        ins(0xc0+slot,label=f"store{j}")
    if mode=="last":
        ins(0xe0,target="class")
        ins(rng.randrange(16))
    ins(0xb0+word[inputs[0]],label="class")
    for j,idx in enumerate(inputs[1:]):
        ins(0xa0+4*tmp)
        ins(0xb0+word[idx])
        op = {"shl":1, "and":3, "one":4, "carry":(4,5)[j]}.get(mode,5)
        ins((op<<4)+tmp)
    cond=0xd0
    if mode=="shl":
        ins(0x70)
        cond=0xe0
    elif mode in ("carry","borrow"):
        ins((0x10 if mode=="carry" else 0x20)+high)
        cond=0xe0
    elif mode!="one":
        ins(0x30+low)
    ins(cond,target="alternate")
    ins(0xb0+bins[0])
    ins(0x10+(tmp if mode in ("shl","variable") else high))
    ins(0xc0+bins[0])
    ins(0xf0,target="return")
    ins(0xb0+bins[1],label="alternate")
    ins((0x50 if mode=="xor" else 0x20)+low)
    ins(0xc0+bins[1])
    if mode=="spill":
        ins(0xb0+bins[2])
        ins(0x10+high)
        ins(0xc0+bins[2])
    if mode=="feedback":
        ins(0xa0+4*low)
    ins(0xf0,target="return")
    row = dict(name=f"stride_{index:02}",family="stride",hex=build.finish(),description=description,
               head=build.head)
    model = dict(slots=word, step=sum(a<<(4*i) for i,a in enumerate(addends)),
                 inputs=inputs, classifier=build.labels["class"], bins=bins[:2], mode=mode)
    return row,model


def corpus():
    verify()
    seeds = json.loads((HERE/"seeds.json").read_text())
    if seeds["manifest"] != sha(PIN):
        raise ValueError("seed manifest mismatch")
    rng = random.Random(int(seeds["stride"],16))
    pairs = [create(rng, i, *cfg) for i,cfg in enumerate(CONFIG)]
    images = {record["hex"] for record,_ in pairs}
    old = json.loads((HERE.parent/"v3.5"/"roms.json").read_text())
    if len(images)!=len(pairs) or images.intersection(old.values()):
        raise ValueError("duplicate ROM")
    return pairs


def write_or_check(filename, data):
    contents = json.dumps(data,indent=2)+"\n"
    where = HERE/filename
    if where.exists():
        if contents!=where.read_text():
            raise ValueError(f"{filename} drift")
    else:
        with where.open("x") as f:
            f.write(contents)


if __name__=="__main__":
    write_or_check("stride_roms.json",[r for r,_ in corpus()])
