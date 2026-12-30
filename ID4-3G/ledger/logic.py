from blocks.arithmetic import arithmetic, bitwise, decoder, ripple_adder, zero
from blocks.datapath import choose, select_word


def _words(width, *words):
    if any(len(word) != width for word in words):
        raise ValueError(("bus width", width))


def id4_alu(c, opcode, a, b, imm, mem, flags):
    _words(4, opcode, a, b, imm, mem, flags)
    op = decoder(c, opcode)
    old_z, old_c, old_n, old_v = flags
    total, (carry, _, _, overflow, _) = arithmetic(c, a, b, op[2], c.lo)
    left = [c.lo, *a[:3]]
    right = [*a[1:], c.lo]
    idle = [c.lo] * 4
    result = select_word(c, [
        idle, total, total, *bitwise(c, a, b), left, right,
        imm, b, mem, idle, idle, idle, idle
    ], opcode)
    math = c.or_(op[1], op[2])
    shift = c.or_(op[7], op[8])
    logic = c.or_(op[3], op[4], op[5], op[6])
    set_zn = c.or_(math, shift, logic, op[11])
    write = c.or_(set_zn, op[9], op[10])
    link = c.mux(shift, old_c, c.mux(op[8], a[3], a[0]))
    status = [
        c.mux(set_zn, old_z, zero(c, result)),
        c.mux(math, link, carry),
        c.mux(set_zn, old_n, result[3]),
        c.mux(math, old_v, overflow)
    ]
    return result, status, write


def id4_pc(c, pc, opcode, imm, flags):
    _words(8, pc)
    _words(4, opcode, imm, flags)
    op = decoder(c, opcode)
    taken = c.or_(op[15], c.and_(op[13], flags[0]), c.and_(op[14], flags[1]))
    delta = choose(c, taken, [c.hi] + [c.lo] * 7, [*imm, *([imm[3]] * 4)])
    return ripple_adder(c, pc, delta)[0], taken


def id4_execute(c, instruction, registers, memory_read, flags, pc):
    _words(8, instruction, pc)
    _words(4, registers, *registers, memory_read, flags)
    imm, opcode = instruction[:4], instruction[4:]
    a = select_word(c, registers, imm[2:])
    b = select_word(c, registers, imm[:2])
    result, status, write = id4_alu(c, opcode, a, b, imm, memory_read, flags)
    op = decoder(c, opcode)
    load = c.or_(op[9], op[11])
    target = choose(c, load, imm[2:], [c.lo, c.lo])
    enables = decoder(c, target, write)
    next_words = [choose(c, en, old, result) for en, old in zip(enables, registers)]
    next_pc, taken = id4_pc(c, pc, opcode, imm, flags)
    return next_words, status, next_pc, taken, imm, list(registers[0]), op[12]


def id4_case():
    from ledger.network import Circuit
    from verify.id4 import CPU, pack
    c = Circuit("id4_execute")
    instruction, registers = c.input("instruction", 8), c.input("registers", 16)
    memory, status, pc = c.input("memory", 4), c.input("flags", 4), c.input("pc", 8)
    words = [registers[i:i+4] for i in range(0, 16, 4)]
    result, flags, target, taken, address, data, store = id4_execute(
        c, instruction, words, memory, status, pc)
    c.output("next_registers", [x for word in result for x in word])
    for name, value in (("next_flags", flags), ("next_pc", target), ("taken", taken),
                        ("address", address), ("write_data", data), ("store", store)):
        c.output(name, value)
    for i, byte in enumerate(bytes.fromhex(
            "00 11 26 3B 4C 55 6F 78 80 9D A6 BC C8 DF E3 F0 D7 E8 F8")):
        cpu = CPU()
        cpu.r = [(i*5 + k*3 + k*i) % 16 for k in range(4)]
        cpu.flags = (3*i+2) % 16
        cpu.pc = (255+17*i) % 256
        op, imm = divmod(byte, 16)
        cpu.ram[imm] = (7*i+9) % 16
        drive = dict(instruction=byte, registers=pack(cpu.r), memory=cpu.ram[imm],
                     flags=cpu.flags, pc=cpu.pc)
        branch = op == 15 or op == 13 and cpu.flags & 1 or op == 14 and cpu.flags & 2
        data = cpu.r[0]
        cpu.step(byte)
        c.test(drive, dict(next_registers=pack(cpu.r), next_flags=cpu.flags, next_pc=cpu.pc,
                           taken=int(bool(branch)), address=imm, write_data=data, store=int(op == 12)))
    return c
