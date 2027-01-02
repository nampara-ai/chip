from pathlib import Path
import tempfile
import subprocess
import json
import shutil

here = Path(__file__).resolve().parent
changes = {
    "one early": ("fixed", "edge.count-1n", "edge.count"),
    "wrong offset": ("fixed", "v[i].pulses+BigInt(phase)", "v[i].pulses"),
    "drop setter": ("fixed", "z[0]^value:value", "z[0]^value:z[0]"),
    "wrap shift": ("fixed", "if(i===size&&m>BigInt(size))", "if(false)"),
    "wrong exponent": ("fixed", "const d=BigInt(every)", "const d=BigInt(every)+1n"),
    "proof": ("fixed", "law.accepted&&isDeepStrictEqual(law.proof(),structuredClone(claim))", "law.accepted"),
    "port index": ("network", "v[j].age))/delay[j]", "v[i].age))/delay[j]"),
    "pulse residue": ("network", "count[i]+r", "count[i]"),
    "silent watch": ("network", "rows[j].emit&&t<=stop", "t<=stop"),
    "second digit": ("network", "n>>(4*(d-i-1))", "n>>(4*i)"),
}
with tempfile.TemporaryDirectory() as name:
    folder = Path(name) / "residue" / "phase"
    folder.mkdir(parents=True)
    for sibling in ("mosaic", "spectrum", "helix"):
        (folder.parent.parent / sibling).symlink_to(here.parent.parent / sibling)
    (folder.parent / "web").symlink_to(here.parent / "web")
    for filename in ("networks.js", "fixed.js"):
        shutil.copy(here / filename, folder)
    source = (here / "phase.js").read_text()

    def test(case, text, fail):
        (folder / "phase.js").write_text(text)
        args = ["fixed.js"] if case == "fixed" else ["networks.js", "0"*32]
        result = subprocess.run(["node", *args], cwd=folder, capture_output=True, text=True, timeout=45)
        if result.returncode != int(fail):
            raise ValueError((label, result.stderr[:100]))
        if fail and case == "fixed" and not any(e in result.stderr for e in ("AssertionError", "RangeError: delivery order")):
            raise ValueError((label, result.stderr[:300]))
        if fail and case == "network" and not json.loads(result.stdout)["failures"]:
            raise ValueError(label)

    for label in ("fixed", "network"):
        test(label, source, False)
    for label, (case, old, new) in changes.items():
        if source.count(old) != 1:
            raise ValueError(label)
        test(case, source.replace(old, new), True)
    for label in ("fixed", "network"):
        test(label, source, False)
    print(json.dumps({"rejected": list(changes)}))
