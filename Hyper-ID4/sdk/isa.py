import re
from typing import NamedTuple


class Instruction(NamedTuple):
    mnemonic: str
    operands: str
    flags: str
    effect: str


ISA = (
    Instruction("NOP", "[n]", "", "Advance the PC. All four operand bits are ignored."),
    Instruction("ADD", "Rd, Rs", "ZCNV", "Rd receives Rd + Rs modulo 16. C records carry."),
    Instruction("SUB", "Rd, Rs", "ZCNV", "Rd receives Rd - Rs modulo 16. C is set when Rd >= Rs before subtraction."),
    Instruction("AND", "Rd, Rs", "ZN", "Rd receives Rd AND Rs."),
    Instruction("OR", "Rd, Rs", "ZN", "Rd receives Rd OR Rs."),
    Instruction("XOR", "Rd, Rs", "ZN", "Rd receives Rd XOR Rs."),
    Instruction("NOT", "Rd[, Rs]", "ZN", "Complement the four bits of Rd. Rs is ignored."),
    Instruction("SHL", "Rd[, Rs]", "ZCN", "Shift Rd left once. C receives bit 3. Rs is ignored."),
    Instruction("SHR", "Rd[, Rs]", "ZCN", "Shift Rd right once with zero fill. C receives bit 0. Rs is ignored."),
    Instruction("LDI", "n", "", "Load the immediate nibble n into R0."),
    Instruction("MOV", "Rd, Rs", "", "Copy Rs into Rd."),
    Instruction("LD", "n", "ZN", "Load RAM[n] into R0."),
    Instruction("ST", "n", "", "Store R0 into RAM[n]."),
    Instruction("JZ", "offset", "", "Add offset to this PC when Z is set. Otherwise advance by one."),
    Instruction("JC", "offset", "", "Add offset to this PC when C is set. Otherwise advance by one."),
    Instruction("JMP", "offset", "", "Add the signed offset to this PC modulo 256."),
)
_OPS = {ins.mnemonic: op for op, ins in enumerate(ISA)}
_LABEL = re.compile(r"[A-Za-z_][A-Za-z_0-9]*")


def _image(image):
    if not isinstance(image, (bytes, bytearray, memoryview)):
        raise TypeError("ROM must be bytes, a bytearray or a memoryview")
    image = bytes(image)
    if not 1 <= len(image) <= 256:
        raise ValueError("ROM length must be 1 to 256 bytes")
    return image


def decode(byte):
    if type(byte) is not int or not 0 <= byte <= 255:
        raise ValueError("Expected an instruction byte in 0..255")
    op, x = divmod(byte, 16)
    name = ISA[op].mnemonic
    if op == 0 and x == 0:
        return name
    if 1 <= op <= 8 or op == 10:
        d, s = divmod(x, 4)
        if op in (6, 7, 8) and not s:
            return f"{name} R{d}"
        return f"{name} R{d}, R{s}"
    if op >= 13 and x >= 8:
        x -= 16
    return f"{name} {x}"


def disassemble(image):
    return "".join(decode(byte) + "\n" for byte in _image(image))


def _number(token):
    if not re.fullmatch(r"[+-]?(?:0[xX][0-9a-fA-F]+|[0-9]+)", token):
        raise ValueError(f"expected a decimal or hex number, got {token!r}")
    return int(token, 16 if "x" in token.lower() else 10)


def _register(token):
    if not re.fullmatch(r"[Rr][0-3]", token):
        raise ValueError(f"expected R0 through R3, got {token!r}")
    return int(token[1])


def _encode(line, pc, labels):
    parts = line.split(None, 1)
    name = parts[0].upper()
    if name not in _OPS:
        raise ValueError(f"unknown instruction {name!r}")
    op = _OPS[name]
    args = [part.strip() for part in parts[1].split(",")] if len(parts) == 2 else []
    if op == 0 and not args:
        return 0
    if op in (6, 7, 8) and len(args) == 1:
        args.append("R0")
    count = 2 if 1 <= op <= 8 or op == 10 else 1
    if len(args) != count or not all(args):
        raise ValueError(f"expected {name} {ISA[op].operands}")
    if count == 2:
        x = 4 * _register(args[0]) + _register(args[1])
    elif op >= 13:
        target = args[0]
        if _LABEL.fullmatch(target):
            if target not in labels:
                raise ValueError(f"undefined label {target!r}")
            delta = (labels[target] - pc + 128) % 256 - 128
        else:
            delta = _number(target)
        if not -8 <= delta <= 7:
            raise ValueError(f"branch offset {delta} outside -8..7 at PC {pc}")
        x = delta & 15
    else:
        x = _number(args[0])
        if not 0 <= x <= 15:
            raise ValueError(f"nibble {x} outside 0..15")
    return (op << 4) | x


def assemble(source):
    if not isinstance(source, str):
        raise TypeError("Assembly source must be text")
    labels = {}
    program = []
    for number, raw in enumerate(source.splitlines(), 1):
        line = raw.partition(";")[0].strip()
        if not line:
            continue
        if len(program) == 256:
            raise ValueError(f"line {number} exceeds the 256-byte ROM")
        if ":" in line:
            label, line = (part.strip() for part in line.split(":", 1))
            if not _LABEL.fullmatch(label):
                raise ValueError(f"line {number} has invalid label {label!r}")
            if label in labels:
                raise ValueError(f"line {number} redefines label {label!r}")
            labels[label] = len(program)
        if line:
            program.append((number, line))
    if not program:
        raise ValueError("Assembly source must contain an instruction")
    for label, pc in labels.items():
        if pc == len(program):
            raise ValueError(f"label {label!r} has no following instruction")
    code = bytearray()
    for number, line in program:
        try:
            code.append(_encode(line, len(code), labels))
        except ValueError as error:
            raise ValueError(f"line {number}, {error}") from error
    return bytes(code)
