import argparse
import ast
import json
import re
from hashlib import sha256
from pathlib import Path

import sdk
from benchmarks import workloads
from tools.parts import BENCHES, GROUPS, NAMES, OPTIONS, ROMS, TYPES

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "sdk/catalog.json"
BOOK = ROOT / "sdk/Parts.md"
INVENTORY = ROOT / "tools/inventory.txt"
GENERATED = {"sdk/catalog.json", "sdk/Parts.md", "Hyper-ID4-SDK.zip", "SHA256SUMS"}
C_FUNCTION = re.compile(r"^((?:static )?(?:inline )?\w+ (\w+)\([^;()]*\))\s*([{;])", re.M)
C_TYPE = re.compile(r"^typedef (?:(?:struct|enum) \{[^}]*\} (\w+)|uint16_t (\w+)|void \(\*(\w+)\)\([^;]*\));", re.M)
C_END = re.compile(r"^\}", re.M)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inventory():
    require(INVENTORY.is_file() and INVENTORY.resolve() == INVENTORY, "Invalid SDK inventory")
    names = INVENTORY.read_text(encoding="utf-8").splitlines()
    require(names and names == sorted(set(names)), "Use unique sorted lines in tools/inventory.txt")
    for name in names:
        key = Path(name)
        require(name and not key.is_absolute() and key.as_posix() == name and name not in GENERATED
                and set(key.parts).isdisjoint({"..", ".git", "build", "__pycache__"}), f"Invalid SDK path {name!r}")
        path = ROOT / key
        require(path.resolve() == path and path.is_file(), f"Invalid or missing SDK input {name!r}")
    return names


def digest(data):
    return sha256(data).hexdigest()


def check_keys(mapping, expected, label):
    delta = set(mapping).symmetric_difference(expected)
    require(not delta, f"{label} coverage mismatch {sorted(delta)}")


def anchor(path, start, end):
    return f"{path}#L{start}-L{end}"


def span(path, text, match, stop=None):
    return anchor(path, text.count("\n", 0, match.start()) + 1, text.count("\n", 0, stop or match.end()) + 1)


def parse_c(path, text):
    functions, records = {}, {}
    for match in C_FUNCTION.finditer(text):
        declaration, name, sep = match.groups()
        signature = " ".join(declaration.split())
        end = match.end()
        if sep == "{":
            close = C_END.search(text, end)
            require(close, f"Missing closing brace in {path} for {name}")
            end = close.end()
        require(name not in functions, f"Duplicate C function {path} {name}")
        functions[name] = dict(signature=signature, source=span(path, text, match, end),
                               declaration=sep == ";", builder=name)
    for match in C_TYPE.finditer(text):
        name = next(v for v in match.groups() if v)
        records[name] = dict(source=span(path, text, match), language="C",
                             declaration=" ".join(match[0].split()))
    return functions, records


def parse_python(path, text):
    functions, records = {}, {}
    lines = text.splitlines()
    for node in ast.parse(text, filename=path).body:
        if not isinstance(node, (ast.ClassDef, ast.FunctionDef)) or node.name.startswith("_"):
            continue
        source = anchor(path, node.lineno, node.end_lineno)
        if isinstance(node, ast.ClassDef):
            records[node.name] = dict(source=source, language="Python",
                                      declaration="\n".join(lines[node.lineno - 1:node.end_lineno]))
            continue
        header = " ".join(s.strip() for s in lines[node.lineno - 1:node.body[0].lineno - 1])
        require(header.startswith("def ") and header.endswith(":"), f"Expected function header for {node.name}")
        builder = path[:-3].replace("/", ".") + "." + node.name
        functions[node.name] = dict(signature=header[4:-1], source=source, builder=builder)
    return functions, records


def components(names):
    funcs, types, headers = {}, {}, {}
    paths = {path for _, path, _, _ in GROUPS}
    paths.update(p for p in names if p.split("/")[0] in {"include", "src", "layer1", "layer2", "layer3", "layer4"}
                 and p.endswith((".h", ".c")))
    for path in sorted(paths):
        text = (ROOT / path).read_text(encoding="utf-8")
        symbols, records = (parse_python if path.endswith(".py") else parse_c)(path, text)
        for name, item in symbols.items():
            if item.pop("declaration", False):
                require(name not in headers, f"Duplicate declaration for {name}")
                headers[name] = item
            else:
                funcs[path, name] = item
        for name, item in records.items():
            require(name not in types, f"Duplicate type {name}")
            types[name] = item
    check_keys(types, TYPES, "Type")
    for name, item in types.items():
        item["purpose"] = TYPES[name]
    parts = {}
    for family, path, bench, rows in GROUPS:
        for key, purpose, law, note in rows:
            name = NAMES.get(key, key)
            require(key not in parts and bench in BENCHES, f"Invalid component {key}")
            require((path, name) in funcs, f"Missing implementation of {name} in {path}")
            require(all(s.strip() for s in (purpose, law, note)), f"Incomplete contract for {key}")
            item = funcs.pop((path, name))
            if path.endswith(".py"):
                role = "Python"
            elif path == "include/id4_state.h":
                role = "C inline"
            elif path.startswith("src/") or item["signature"].startswith("static "):
                role = "Internal C"
            else:
                require(name in headers, f"Missing public declaration for {name}")
                proto = headers.pop(name)
                require(proto["signature"] == item["signature"], f"Declaration mismatch for {name}")
                role = "C library"
                item["header"] = proto["source"]
            parts[key] = dict(family=family, role=role, purpose=purpose, law=law, note=note, **item, bench=bench)
    require(not funcs and not headers, f"Uncataloged functions {sorted(funcs)} {sorted(headers)}")
    check_keys(sdk.__all__, {"ISA", "TraceStep", "Instruction"} |
               {k for k, p in parts.items() if p["family"] == "Programming"}, "Python API")
    return parts, types


def instructions():
    isa = {}
    path = "include/id4_state.h"
    text = (ROOT / path).read_text(encoding="utf-8")
    cases = list(re.finditer(r"^ +case (\d+):", text, re.M))
    require([int(c[1]) for c in cases] == list(range(16)), "Scalar instruction dispatch changed")
    for op, ins in enumerate(sdk.ISA):
        require(ins.mnemonic not in isa, f"Duplicate instruction {ins.mnemonic}")
        low = op * 16
        encodings = {f"{n:02X}": sdk.decode(n) for n in range(low, low + 16)}
        require(sdk.assemble("\n".join(encodings.values())) == bytes(range(low, low + 16)),
                f"Non-reversible opcode {op}")
        isa[ins.mnemonic] = dict(opcode=f"{op:X}", **ins._asdict(), encodings=encodings,
                                  source=span(path, text, cases[op]))
    require(len(isa) == 16, "Expected 16 instruction families")
    return isa


def controls():
    path = "src/hyper_cpu.c"
    text = (ROOT / path).read_text(encoding="utf-8")
    opts = {m[1]: span(path, text, m) for m in re.finditer(r'strcmp\(arg, "(--[a-z-]+)"\)', text)}
    check_keys(opts, OPTIONS, "Command option")
    return {flag: dict(purpose=OPTIONS[flag], source=link) for flag, link in opts.items()}


def result_fields():
    path = "src/hyper_cpu.c"
    text = (ROOT / path).read_text(encoding="utf-8")
    matches = list(re.finditer(r'\\"(\w+)\\":', text))
    fields = {m[1]: span(path, text, m) for m in matches}
    require(len(matches) == len(fields), "Duplicate native output key")
    meanings = {
        "mode": "Selected execution mode, baseline, jit_native, hyper_v3 or exact_state",
        "run": "One-based index in the current repeat series",
        "cycles": "Requested architectural cycles in this reset run",
        "pc": "Next instruction address, 0 through 255",
        "registers": "Unsigned packed register word with R0 in bits 3 through 0",
        "flags": "Z, C, N and V in bits 0, 1, 2 and 3 respectively",
        "ram": "16 lowercase hexadecimal digits, with RAM[0] on the right"
    }
    guide = (ROOT / "sdk/README.md").read_text(encoding="utf-8")
    section = guide.partition("## Output record\n")[2].partition("### Check a stream\n")[0]
    for name, purpose in re.findall(r"^\| `(\w+)` \| (.+) \|$", section, re.M):
        require(name not in meanings, f"Duplicate field in guide {name}")
        meanings[name] = purpose
    check_keys(fields, meanings, "Field guide")
    types = dict.fromkeys(("mode", "ram"), "string")
    types["cache_loaded"] = "boolean"
    types.update(dict.fromkeys(("wall_s", "compile_s", "verify_s", "jit_s", "eff_ghz", "speedup_vs_3ghz",
                                "l2_spec_hit_pct"), "number"))
    return {name: dict(type=types.get(name, "integer"), purpose=meanings[name], source=src)
            for name, src in fields.items()}


def programs(hashes):
    check_keys(ROMS, workloads.ROMS, "ROM image")
    check_keys(ROMS, workloads.PERIODS, "Period")
    check_keys(ROMS, workloads.STATES, "State oracle")
    check_keys({name for name in hashes if name.startswith("roms/")}, {"roms/" + k + ".rom" for k in ROMS}, "ROM files")
    result = {}
    for key, (title, note) in ROMS.items():
        path = f"roms/{key}.rom"
        image = workloads.ROMS[key]
        require(hashes[path] == digest(image), f"Regenerate {path} with make roms")
        trace = sdk.trace(image, 128)
        for step in trace:
            require(step[3:] == workloads.STATES[key](step.cycle), f"ROM oracle mismatch {key} at {step.cycle}")
        result[key] = dict(purpose=title, note=note, path=path, size=len(image), sha256=hashes[path],
                           period_cycles=str(workloads.PERIODS[key]), bench="dispatch",
                           command=f"build/hyper_cpu --rom {path} --no-skip --cycles 1000003")
    return result


def weighted_images(hashes):
    path = "tests/weighted.json"
    require(path in hashes, "Missing published fixture set")
    data = json.loads((ROOT / path).read_text())
    require(len(data) == 16, "Expected sixteen published fixtures")
    rows = {}
    for name, raw in data.items():
        image = bytes.fromhex(raw)
        require(name.isidentifier() and raw == image.hex() and 1 <= len(image) <= 256,
                f"Invalid fixture {name}")
        if name in workloads.ROMS:
            require(image == workloads.ROMS[name], f"Bundled image differs for {name}")
        rows[name] = dict(path=path, size=len(image), sha256=digest(image), hex=raw,
                          bench="weighted", command=f"build/hyper_cpu --hex {raw} --cycles 1000003 --exact")
    return rows


def api_fingerprint(doc):
    fields = ("family", "bench", "builder", "signature")
    contract = {
        "functions": {name: [part[k] for k in fields] for name, part in doc["parts"].items()
                      if part["role"] != "Internal C"},
        "types": {name: t["declaration"] for name, t in doc["types"].items()},
        "instructions": {name: [op["flags"], op["encodings"]] for name, op in doc["instructions"].items()},
        "options": sorted(doc["options"])
    }
    return digest(json.dumps(contract, sort_keys=True, separators=(",", ":")).encode())


def build():
    names = inventory()
    hashes = {p: digest((ROOT / p).read_bytes()) for p in names}
    parts, types = components(names)
    benches = {}
    for name, (path, command, purpose) in BENCHES.items():
        require(path in hashes, f"Missing fixture {path}")
        benches[name] = dict(source=path, command=command, purpose=purpose, sha256=hashes[path])
    check_keys(benches, {p["bench"] for p in parts.values()}, "Fixture")
    for record in [*parts.values(), *types.values()]:
        require(record["source"].split("#")[0] in hashes, f"Unlisted file {record['source']}")
    version = "3.8"
    marker = (ROOT / "include/hyper_id4.h").read_text(encoding="utf-8")
    require(f'#define HYPER_ID4_VERSION "{version}"' in marker.splitlines(), "Header version mismatch")
    doc = dict(schema="hyper-id4.sdk/1", version=version, guide="sdk/README.md", parts=parts,
               benches=benches, types=types, instructions=instructions(), options=controls(),
               fields=result_fields(), roms=programs(hashes), workloads=weighted_images(hashes), source_sha256=hashes)
    doc["api_sha256"] = api_fingerprint(doc)
    return doc


def render(doc):
    parts = doc["parts"]
    page = [f'# Hyper-ID4 v{doc["version"]} component catalog', "",
            "[Field guide](README.md) · [Machine index](catalog.json) · [Programming](Programming.md) · [Execution](Engine.md) · [Exact queries](Exact.md)", "",
            f"Find any of the {len(parts)} functions by name, follow the implementation link, then run the associated check from the product directory. Each command exercises a whole fixture. "
            "The C library and inline functions are available through [hyper_id4.h](../include/hyper_id4.h). Internal C names locate implementation details. "
            "The Python entries name their defining modules. For local JSON lookup, run the following commands.", "",
            "```sh", "python3 -B -m tools.atlas id4_step", "python3 -B -m tools.atlas --rom lfsr32",
            "python3 -B -m tools.atlas --workload hist32", "python3 -B -m tools.atlas --opcode E4", "python3 -B -m tools.atlas --option=--no-skip",
            "python3 -B -m tools.atlas --option=--exact", "python3 -B -m tools.atlas --field skipped_cycles", "```", ""]
    families = list(dict.fromkeys(p["family"] for p in parts.values()))
    sections = ["Instructions", "ROMs", "Published workloads", "Options", "Types", *families, "Checks"]
    page += [" · ".join(f"[{f}](#{f.lower().replace(' ', '-')})" for f in sections), "",
             "## Instructions", "",
             "The high nibble selects an instruction family. The flags column lists the bits the instruction can write. A blank group preserves all flags. "
             "Select a family to see its scalar implementation. The machine index lists all 256 encodings, including aliases.", "",
             "| High nibble | Assembly | Flags | Effect |", "|---|---|---|---|"]
    for name, record in doc["instructions"].items():
        assembly = f'{name} {record["operands"]}'.rstrip()
        page.append(f'| {record["opcode"]} | [`{assembly}`](../{record["source"]}) | {record["flags"]} | {record["effect"]} |')
    page += ["", "## ROMs", "",
             "Each period counts recurring guest cycles after startup. The JSON preserves these integers as decimal strings for exact transport. "
             "The example commands in the index use strict execution for 1,000,003 guest cycles.", "",
             "| ROM | Bytes | Period in cycles | Behavior |", "|---|---:|---:|---|"]
    for name, rom in doc["roms"].items():
        page.append(f'| [{name}](../{rom["path"]}) | {rom["size"]} | {int(rom["period_cycles"]):,} | {rom["note"]} |')
    page += ["", "## Published workloads", "",
             "The [fixture set](../tests/weighted.json) contains the sixteen pre-existing benchmark images. "
             "Use `python3 -B -m tools.atlas --workload NAME` for the bytes, SHA-256 and an exact command. "
             "The [query guide](Exact.md) maps these images to the selected mathematical methods.", "",
             "| Workload | Bytes | SHA-256 |", "|---|---:|---|"]
    for name, item in doc["workloads"].items():
        page.append(f'| `{name}` | {item["size"]} | `{item["sha256"]}` |')
    page += ["", "## Options", "", "These options belong to the native executable `build/hyper_cpu`. "
             "The [programming guide](Programming.md) describes the Python front end. "
             "The index also maps every [result field](README.md#output-record) to its type, meaning and output statement.", "",
             "| Argument | Action |", "|---|---|"]
    for key, item in doc["options"].items():
        page.append(f'| [`{key}`](../{item["source"]}) | {item["purpose"]} |')
    page += ["", "## Types", "", "Select a type to inspect its exact field order. "
             "The machine index includes the declarations. The packed loop and CLI types are private.", "",
             "| Type | Language | Purpose |", "|---|---|---|"]
    for name, item in doc["types"].items():
        page.append(f'| [`{name}`](../{item["source"]}) | {item["language"]} | {item["purpose"]} |')
    page.append("")
    for family in families:
        page += [f"## {family}", ""]
        for name, item in parts.items():
            if item["family"] != family:
                continue
            bench = doc["benches"][item["bench"]]
            refs = [item["role"], f'[Implementation](../{item["source"]})']
            if "header" in item:
                refs.append(f'[Declaration](../{item["header"]})')
            refs.append(f'[{item["bench"]} fixture](../{bench["source"]})')
            signature = item["signature"]
            if item["role"] == "Python":
                signature = item["builder"] + signature[signature.index("("):]
            page += [f"### {name}", "", item["purpose"], "", f"`{signature}`", "",
                     f'`{item["law"]}`', "", item["note"], "", " · ".join(refs), "",
                     f'`{bench["command"]}`', ""]
    page += ["## Checks", "",
             "Use `make sdk-check` to validate this page and its index. The commands below run the corresponding executable tests. "
             "The electrical and code generation checks require additional time. "
             "The [catalog tests](../tests/test_catalog.py) also cover the API fingerprint and reference adapter.", "",
             "| Fixture | Coverage | Command |", "|---|---|---|"]
    for name, bench in doc["benches"].items():
        page.append(f'| [{name}](../{bench["source"]}) | {bench["purpose"]} | `{bench["command"]}` |')
    page += ["", "The [release guide](Release.md) covers refreshing and packaging the catalog.", ""]
    return "\n".join(page)


def outputs(doc):
    return {INDEX: (json.dumps(doc, ensure_ascii=False, indent=2) + "\n").encode(),
            BOOK: render(doc).encode()}


def lookup(doc, args):
    if args.list:
        return {k: list(doc[k]) for k in ("parts", "types", "instructions", "options", "fields", "roms", "workloads", "benches")}
    if args.opcode:
        value = args.opcode.upper().removeprefix("0X")
        require(re.fullmatch("[A-F0-9]{2}", value), "Expected one byte in hexadecimal, for example E4")
        row = next(r for r in doc["instructions"].values() if value in r["encodings"])
        return dict(byte=value, assembly=row["encodings"][value], **row)
    name = args.name
    for entry, kind in ((args.rom, "roms"), (args.workload, "workloads"),
                        (args.option, "options"), (args.field, "fields")):
        if entry is not None:
            require(entry in doc[kind], f"Unknown {kind} entry {entry!r}")
            return dict(id=entry, **doc[kind][entry])
    if name in doc["parts"]:
        item = doc["parts"][name]
        return dict(id=name, **item, fixture=doc["benches"][item["bench"]])
    for kind in ("types", "instructions", "roms"):
        if name in doc[kind]:
            return dict(id=name, **doc[kind][name])
    raise ValueError(f"Unknown part {name!r}. Use --list for available names.")


def main(args=None, *, quiet=False):
    parser = argparse.ArgumentParser(description="Check the Hyper-ID4 catalogs or look up a component as JSON.")
    choices = parser.add_mutually_exclusive_group()
    choices.add_argument("name", nargs="?", help="function, type, mnemonic or ROM")
    choices.add_argument("--list", action="store_true", help="list lookup names")
    choices.add_argument("--opcode", metavar="BYTE", help="instruction byte in hex")
    choices.add_argument("--option", metavar="FLAG", help="native CLI option, for example --option=--cycles")
    choices.add_argument("--field", metavar="KEY", help="native JSON output field")
    choices.add_argument("--rom", metavar="NAME", help="bundled ROM")
    choices.add_argument("--workload", metavar="NAME", help="published weighted fixture, including its bytes")
    choices.add_argument("--refresh", action="store_true", help="regenerate the machine index and component guide")
    opts = parser.parse_args(args)
    try:
        doc = build()
        for path, data in outputs(doc).items():
            if opts.refresh:
                require(not path.is_symlink(), f"Refusing to replace symlink {path.name}")
                path.write_bytes(data)
            elif not path.is_file() or path.read_bytes() != data:
                raise ValueError(f"Stale {path.name}. Run make sdk-refresh.")
        if quiet:
            return
        if opts.list or any(v is not None for v in (opts.name, opts.opcode, opts.option, opts.field, opts.rom, opts.workload)):
            print(json.dumps(lookup(doc, opts), ensure_ascii=False, indent=2))
        else:
            print(f'Hyper-ID4 {doc["version"]} checked {len(doc["parts"])} functions, {len(doc["types"])} types, '
                  f'{len(doc["options"])} options, 256 encodings and {len(doc["roms"])} ROMs plus {len(doc["workloads"])} published workloads')
    except (ValueError, OSError) as exc:
        parser.exit(1, f"atlas: {exc}\n")


if __name__ == "__main__":
    main()
