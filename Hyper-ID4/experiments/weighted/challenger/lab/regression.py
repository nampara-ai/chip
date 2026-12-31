import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LAB = ROOT / "lab"


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise ValueError(before)
    return text.replace(before, after)


def prepare(folder, compiler):
    folder.mkdir(parents=True)
    (folder.parents[1] / "projection").symlink_to(ROOT.parent / "projection", target_is_directory=True)
    driver = (LAB / "run.js").read_text()
    driver = replace_once(driver, '"../web/weighted.js"', json.dumps(str(compiler)))
    driver = replace_once(driver, 'legacy?["weighted"]:["weighted","auto"]', '["weighted","auto"]')
    (folder / "run.js").write_text(driver)
    study = (LAB / "study.py").read_text()
    study = replace_once(study, '["weighted"] if legacy else ["weighted", "auto"]', '["weighted", "auto"]')
    (folder / "study.py").write_text(study)


def compare(folder, legacy):
    filename = "projection.json" if legacy else "results.json"
    archived = json.loads((LAB / filename).read_text())
    seed = "prior" if legacy else (LAB / "SEED").read_text().strip()
    raw = subprocess.check_output([sys.executable, "-B", folder / "study.py", seed], timeout=360)
    actual = json.loads(raw)
    if legacy:
        archived["checked"]["calls"] *= 2
    for key in sorted(set(actual) | set(archived)):
        if key not in actual or key not in archived or actual[key] != archived[key]:
            raise ValueError((filename, key))
    return {key: actual[key] for key in ("boards", "roms", "input_sha256", "answer_sha256", "checked")}


def run(compiler):
    with TemporaryDirectory() as directory:
        folder = Path(directory) / "weighted" / "lab"
        prepare(folder, compiler)
        return {name: compare(folder, name == "projection") for name in ("weighted", "projection")}


if __name__ == "__main__":
    print(json.dumps(run(HERE.parent / "selector.js"), sort_keys=True, indent=2))
