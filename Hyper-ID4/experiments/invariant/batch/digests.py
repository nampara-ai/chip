import json
from pathlib import Path

folder = Path(__file__).resolve().parent.parent / "evidence"


def load(name):
    return json.loads((folder / (name + ".json")).read_text())


def check(a, b, seed):
    key = (folder / seed).read_text().strip()
    if a["key"] != key or b["key"] != key or len(a["records"]) != 24 or len(b["records"]) != 24:
        raise ValueError(seed)
    for x, y in zip(a["records"], b["records"]):
        for field in ("id", "input", "answers"):
            if x[field] != y[field]:
                raise ValueError((field, x["id"]))
    for item in (a, b):
        if item["mismatches"] or item["accepted"] + item["refused"] != 24:
            raise ValueError(seed)
        if item["matched"] != 6 * item["accepted"] or item["unanswered"] != 6 * item["refused"]:
            raise ValueError(seed)
    print(seed, a["accepted"], b["accepted"], "same inputs and references")


check(load("transfer"), load("retest"), "TRANSFER_SEED")
check(load("newBase"), load("newBatch"), "BATCH_SEED")
