from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from context.lab.images import image as source, stream

old = (HERE.parents[1]/"context/lab/SEED").read_text().strip()
fresh = ("triple", "four", "mesh", "public")


def image(seed, family, index):
    if family == "prior":
        return source(old, "control", index)
    key = "quotient/" + seed + "/" + family
    rng = stream(key,"aux",index)
    base = family if family in ("mesh", "public") else "control"
    board, starts, rows = source(key, base, index)
    gates = 3 if family == "triple" else 4
    device = board["devices"][0]
    rom = device["rom"]
    for j in range(gates):
        row = rows[j]
        row.update(op=1, src=1+j%2, carry=True)
        rom[(row["start"]+2)%256] = 16 + row["src"]
        rom[(row["end"]-1)%256] = 224 + (rom[(row["end"]-1)%256]&15)
    if base in ("mesh", "public"):
        watches = device["watches"]
        lows = rng.sample(range(1, gates),2)
        watches[17:19] = [
            dict(watches[15], ram=[[rows[d]["d"],1,1] for d in lows]),
            dict(watches[15], ram=[[rows[lows[0]]["d"],2,2]])]
        for bitmask in [1<<17,(1<<18)|(1<<17)]:
            target = rng.choice([j for j in range(gates,15) if j != rows[-1]["direct"]])
            board["wires"].append(dict(source=0,target=0,trigger=str(bitmask),mode="xor",
                                        digit=rows[target]["d"],field="ram",index=rows[lows[1]]["d"],
                                        scale=rng.choice([-7,3,5]),bias=rng.randrange(16)))
    return board, starts, rows


def population(seed):
    for family in ("prior", *fresh):
        for index in range(8 if family == "prior" else 6):
            yield family, index, image(seed, family, index)
