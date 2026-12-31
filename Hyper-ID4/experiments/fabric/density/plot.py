import csv
import math
import sys

table = {(int(r["last"]), int(r["k"]), r["method"]): r for r in csv.DictReader(sys.stdin)}
levels = [-1, *range(8, -1, -1)]
curves = [("direct", 1, "#1d3349", "Direct"),
          ("flat", 1, "#ada084", "Flat"),
          ("fold", 1, "#ca541e", "Fold, last"),
          ("fold", 0, "#4a7eab", "Fold, first"),
          ("adapt", 1, "#048570", "Adaptive, last")]
times = [[int(table[last, k, m]["wall_ns"])/1e6 for k in levels] for m, last, _, _ in curves]
floor, ceil = math.floor(math.log10(min(map(min, times)))), math.ceil(math.log10(max(map(max, times))))
xs = [94+i*93 for i in range(len(levels))]
print('<svg xmlns="http://www.w3.org/2000/svg" width="1020" height="635" viewBox="0 0 1020 635">')
print('<rect width="1020" height="635" rx="16" fill="#fbfaf6"/>')
print('<g font-family="DejaVu Sans, sans-serif" fill="#1d3349">')


def text(x, y, caption, size=14, weight=400, anchor="start"):
    print(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{caption}</text>')


def line(x, y, x2, y2, color="#d8d8d0", width=1):
    print(f'<path d="M{x} {y} L{x2} {y2}" stroke="{color}" stroke-width="{width}"/>')


def ypoint(t):
    return round(148+245*(ceil-math.log10(t))/(ceil-floor), 2)


text(34, 42, "Host interactions and the cost of replay", 25, 700)
text(34, 72, "Median wall time in milliseconds on a log scale. First and last refer to publisher order.", 16)
for ix, (m, last, color, caption) in enumerate(curves):
    x = 57+187*ix
    line(x, 108, x+23, 108, color, 4)
    text(x+32, 113, caption, 15)
for power in range(floor, ceil+1):
    y = ypoint(10**power)
    line(86, y, 954, y)
    text(71, y+5, f"{10**power:g}", 14, anchor="end")
for (_, _, color, _), scale in zip(curves, times):
    points = " ".join(f"{x},{ypoint(v)}" for x, v in zip(xs, scale))
    print(f'<polyline points="{points}" stroke="{color}" fill="none" stroke-width="3" stroke-linejoin="round"/>')
    for x, value in zip(xs, scale):
        print(f'<circle cx="{x}" cy="{ypoint(value)}" r="4" fill="{color}" stroke="#fbfaf6"/>')
text(34, 436, "Leaf clocks covered by local repetition", 16, 700)
text(402, 436, "Adaptive, publisher last", 14)
line(64, 533, 962, 533)
for x, k in zip(xs, levels):
    r = table[1, k, "adapt"]
    coverage = 100*int(r["folded"])/(13*16384)
    h = round(2*coverage, 2)
    print(f'<rect x="{x-22}" y="{533-h}" width="44" height="{h}" fill="#048570" rx="3"/>')
    text(x, 524-h, f"{coverage:.1f}%" if h else "0%", 14, anchor="middle")
    text(x, 559, f'{int(r["signals"]):,}', 14, 700, "middle")
text(510, 586, "Host events per 16,384 clocks, equally spaced scenarios", 15, 700, "middle")
text(510, 613, "13 virtual processors   /   18,895 internal transfers   /   5 measured rounds per point", 14, 400, "middle")
print("</g></svg>")
