import argparse
import json
from pathlib import Path
import sys

from .isa import ISA, _number, assemble, decode, disassemble
from .runtime import _FLAGS, run, trace


def _lookup(selector):
    if selector is None:
        for op, ins in enumerate(ISA):
            yield {"opcode": op, **ins._asdict()}
        return
    for op, ins in enumerate(ISA):
        if selector.upper() == ins.mnemonic:
            yield {"opcode": op, **ins._asdict()}
            return
    try:
        byte = _number(selector)
    except ValueError as exc:
        raise ValueError(f"Unknown mnemonic or instruction byte {selector!r}") from exc
    assembly = decode(byte)
    yield {"opcode": byte >> 4, **ISA[byte >> 4]._asdict(), "byte": byte, "assembly": assembly}


def _execute(args):
    if args.command == "isa":
        for record in _lookup(args.selector):
            print(json.dumps(record))
        return
    if args.command == "assemble":
        source = sys.stdin.read() if args.input == "-" else Path(args.input).read_text(encoding="utf-8")
        image = assemble(source)
        if args.output == "-":
            sys.stdout.buffer.write(image)
        else:
            dest = Path(args.output)
            if args.input != "-" and dest.exists() and dest.samefile(args.input):
                raise ValueError("Source and output paths must differ")
            dest.write_bytes(image)
        return
    if args.input == "-":
        image = sys.stdin.buffer.read(257)
    else:
        with Path(args.input).open("rb") as stream:
            image = stream.read(257)
    if args.command == "disassemble":
        sys.stdout.write(disassemble(image))
    elif args.command == "trace":
        for step in trace(image, args.cycles):
            record = step._asdict()
            record["assembly"] = decode(step.instruction)
            record["ram"] = f"{step.ram:016x}"
            print(json.dumps(record))
    elif args.command == "run":
        print(json.dumps(run(image, args.cycles, mode=args.mode, verify=args.verify)))


def main():
    parser = argparse.ArgumentParser(prog="python3 -m sdk", description="Hyper-ID4 programmer tools")
    commands = parser.add_subparsers(dest="command", required=True)
    asm = commands.add_parser("assemble", help="Encode assembly as a binary ROM")
    asm.add_argument("input", metavar="SOURCE", help="Assembly path or - for standard input")
    asm.add_argument("-o", "--output", required=True, help="ROM path or - for binary standard output")
    for name, help_text in (
        ("disassemble", "Print reassemblable source"),
        ("trace", "Print a JSON record after each reference step"),
        ("run", "Execute the native engine and check its result"),
    ):
        sub = commands.add_parser(name, help=help_text)
        sub.add_argument("input", metavar="ROM", help="Binary path or - for standard input")
        if name != "disassemble":
            sub.add_argument("--cycles", type=int, required=True, help="Positive guest cycle count")
        if name == "run":
            sub.add_argument("--mode", choices=tuple(_FLAGS), default="strict", help="Default strict")
            sub.add_argument("--verify", action="store_true", help="Replay each cycle in Python and compare final state")
    isa = commands.add_parser("isa", help="Look up instruction families or exact bytes")
    isa.add_argument("selector", nargs="?", help="Mnemonic or byte in decimal or 0x hex")
    args = parser.parse_args()
    try:
        _execute(args)
    except (ValueError, OSError, RuntimeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
