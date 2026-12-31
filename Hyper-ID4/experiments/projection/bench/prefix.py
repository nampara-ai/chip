import json
from collections import defaultdict
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent


def profiles(suite):
    data = json.loads((root / f"{suite}.json").read_text())
    rows = defaultdict(list)
    for trial, index, method, spans, cold, total, *rest in data["rows"]:
        if trial and index:
            if spans[0] + spans[1] != cold or sum(spans) != total:
                raise ValueError("inconsistent row")
            for calls in range(1, len(spans)):
                rows[method, index, calls].append(sum(spans[:calls + 1]))
    values = {}
    for key, samples in rows.items():
        if len(samples) != data["rounds"] - 1:
            raise ValueError("missing trial")
        values[key] = median(samples)
    out = {}
    for method in data["methods"]:
        series = []
        for n in range(1, data["reuses"] + 2):
            ratios = [values["dispatch", i, n] / values[method, i, n] for i in range(1, 65)]
            series.append((median(ratios), sum(v > 1 for v in ratios)))
        out[method] = series
    return out


def label(x, y, text, size=17, color="#354b51", align="start", weight=500):
    print(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}" text-anchor="{align}">{text}</text>')


main = profiles("main")
short = profiles("short")
series = [
    (short["project"], "#3857ab", "10,000 forced", "5 5"),
    (main["auto"], "#007463", "100,000 auto", "none"),
    (short["auto"], "#ac4a1a", "10,000 auto", "13 6"),
]
print('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 600" role="img" aria-labelledby="heading details">')
print('<title id="heading">When does compilation pay?</title>')
print('<desc id="details">Cumulative time on the prior compiler divided by cumulative time on the new compiler, including plan setup. Median paired ratios across 64 fresh railway layouts. Values above one favor the new compiler.</desc>')
print('<rect width="1100" height="600" fill="#fafbf8"/>')
print('<g font-family="system-ui, sans-serif" font-variant-numeric="tabular-nums">')
label(44, 41, "DISPATCH    /    EXPLORATORY ANALYSIS", 15, "#007463", weight=700)
label(44, 85, "When does compilation pay?", 34, "#152f35", weight=730)
label(44, 120, "Prior time divided by new time, including setup. Values above 1 favor the new compiler.", 20)
for k in range(5):
    y = 484 - 80 * k
    color = "#76878a" if k == 2 else "#dee4e2"
    print(f'<path d="M98 {y}H815" stroke="{color}" stroke-width="1.5"/>')
    label(83, y + 6, f"{k/2:.1f}×", align="end", weight=650 if k == 2 else 450)
for data, color, name, dash in series:
    points = [(114 + i * 137, round(484 - 160 * v, 2)) for i, (v, wins) in enumerate(data)]
    coords = " ".join(f"{x},{y}" for x, y in points)
    print(f'<polyline points="{coords}" fill="none" stroke="{color}" stroke-width="4" stroke-dasharray="{dash}"/>')
    for i, ((x, y), (ratio, wins)) in enumerate(zip(points, data, strict=True), 1):
        print(f'<circle cx="{x}" cy="{y}" r="5" fill="#fafbf8" stroke="{color}" stroke-width="3">')
        print(f'<title>{name}, request count {i}, {ratio:.3f}×, {wins} of 64 faster</title></circle>')
    label(831, points[-1][1] - 4, name, 18, color, weight=650)
    label(831, points[-1][1] + 19, f'{data[-1][0]:.3f}×', 17, color)
for i in range(6):
    label(114 + i * 137, 511, str(i + 1), 17, align="middle")
label(455, 541, "Requests on one plan", 18, align="middle", weight=650)
label(44, 578, "Median paired ratios across 64 fresh layouts. Each series specifies beats per request and policy.", 16)
print('</g></svg>')
