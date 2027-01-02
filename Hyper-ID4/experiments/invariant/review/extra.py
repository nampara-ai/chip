import json
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent.parent / "evidence"


def read(s):
    return json.loads((root / (s + ".json")).read_text())


panel = read("newBatch")
rows = []
first = None
key = (root / "BATCH_SEED").read_text().strip()
for process in (1, 2, 3):
    doc = read("price" + str(process))
    cases = doc["cases"]
    if first is None:
        first = doc["host"]
    if doc["key"] != key or doc["host"] != first or len(cases) != 24:
        raise ValueError(process)
    if [r["input"] for r in cases] != [r["input"] for r in panel["records"]]:
        raise ValueError("inputs")
    for i, name in enumerate(["oddXor", "evenXor", "pairedXor", "all"]):
        selected = [r for r in cases if i == 3 or r["kind"] == i]
        times = [r["ns"] / 1e6 for r in selected]
        if len(times) != (24 if i == 3 else 8):
            raise ValueError(name)
        rows.append(f"| {process} | {name} | {len(times)} | {median(times):.4f} | {max(times):.4f} | "
                    f"{sum(t >= 1000 for t in times)} |")


print("# Batch first queries\n")
print(f'The fresh [transfer](../transfer/Protocol.md) draw uses `{key}`. '
      f'Three processes ran on {first["model"]}, logical CPU {first["affinity"]}, Node {first["node"]}, '
      f'OMP_NUM_THREADS={first["threads"]}. Process one is primary.\n')
print("Each time starts before compilation and ends after the automatic complete state at one quintillion ticks. "
      "Every measured input digest must match the corresponding untimed record. The same generator supplies "
      "fresh parameters. This [separate study](../batch/README.md) has no timed comparison to Phase or native.\n")
print("| Process | Panel | Graphs | Median ms | Maximum ms | At least 1 s |")
print("| --- | --- | --- | --- | --- | --- |")
print("\n".join(rows))
