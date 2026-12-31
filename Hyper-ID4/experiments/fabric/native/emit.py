import json
import re
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "events"))
from paired import registers, emitted_bodies
from timing import monitor


def init(values):
    return "{" + ",".join(f"{x}ULL" if type(x) is int else init(x) for x in values) + "}"


def emit(spec, target):
    if not spec:
        raise ValueError("empty catalog")
    with tempfile.TemporaryDirectory() as tmp:
        bodies = emitted_bodies(Path(tmp))
    lines, catalog = [], []
    for i, row in enumerate(spec):
        raw = bytes.fromhex(row["rom"])
        if not 1 <= len(raw) <= 256:
            raise ValueError("image size")
        watch = row.get("watch", [[0]*4, [0]*4, 0, 0])
        mask, value, om, ov = watch
        for state in (mask, value):
            for x, cap in zip([*state, om, ov], [2**64, 65536, 256, 256, 256, 256], strict=True):
                if type(x) is not int or not 0 <= x < cap:
                    raise ValueError("invalid field")
        if len(mask) != 4 or mask[3] > 15:
            raise ValueError("invalid mask")
        present = int("watch" in row)
        cond = " && ".join(f"((s.{f}&{m}ULL)=={v&m}ULL)" for f, m, v in
                           zip(("ram", "regs", "pc", "flags"), mask, value) if m) or "1"
        source = []
        for line in monitor(i, raw.hex()).splitlines():
            test = re.search(r"match\(s,(\d+),w\)", line)
            if test:
                if not present or (int(test[1]) ^ ov) & om:
                    continue
                line = line.replace(test[0], cond)
            source.append(line)
            if line.startswith("static Id4Run"):
                source.append("    (void)w;")
        for line in registers(source, bodies):
            if "r.state =" in line:
                lines.append("    r.scalar = r.elapsed;")
            lines.append(line.replace(", const Id4Watch *w", "").replace("    (void)w;", ""))
        catalog.append("    {" + init(raw) + "," + init(watch) + f",{present},run{i}" + "},")
    target.write_text("\n".join([*lines, "static const Image images[] = {", *catalog, "};", ""]))


if __name__ == "__main__":
    emit(json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2]))
