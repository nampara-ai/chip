from benchmarks import lfsr


def ripple():
    image = bytearray(lfsr.ROM[:12])
    for i in range(1, 8):
        image.extend([0xb0+i, 0xe4, 0x70, 0xf5, 0xf9 if i == 1 else 0xfb,
                      0x70, 0x41, 0xc8+i, 0xc0+i, 0xf2, 0xfa])
    image.extend(bytes.fromhex('B0 E4 40 F4 FB 52 F1 C0 B5 E4 40 F4 F8 53 F1 C5 B0 FB'))
    return bytes(image)


ROMS = {
    'shift8': bytes.fromhex('91 A4 9D A8 92 C0 B0 70 C0 B1 E4 70 F4 F9 70 41 C1 E3 F7 FA 51 C1 B0 52 C0 FA'),
    'ripple32': ripple(),
    'classify32': lfsr.ROM[:84] + bytes.fromhex('F2 FB B0 80 E4 C8 F7 FA 80 E3 C9 F2 CA FA'),
    'scan32': lfsr.ROM[:84] + bytes.fromhex('90 AC B0 F2 F8 80 E3 D5 FD 1D FB F9 A3 C8 94 AC FB'),
}
HEADS = {name: 6 if name == 'shift8' else lfsr.ENTRY for name in ROMS}


def period_histograms():
    from math import comb

    ripple_costs = {73+k: comb(7, k) << 25 for k in range(8)}
    ripple_costs[73] -= 1
    scan_costs = {71+4*k: 1 << (28 + max(0, k-1)) for k in range(5)}
    scan_costs[71] -= 1
    return {
        'shift8': {13: 127, 17: 128},
        'ripple32': ripple_costs,
        'classify32': {66: (1 << 31)-1, 67: 1 << 30, 68: 1 << 30},
        'scan32': scan_costs,
    }


CYCLE_PERIODS = {name: sum(k*count for k, count in hist.items())
                 for name, hist in period_histograms().items()}


def transition(name, ram):
    if name == 'shift8':
        feedback = bool(ram & 128)
        out = (ram << 1 & 255) ^ (0x1d if feedback else 0)
        return (ram & ~255) | out, 17 if feedback else 13
    x = ram & 0xffffffff
    shifted = (x << 1) & 0xffffffff
    out = shifted ^ (0x00400007 if x >> 31 else 0)
    digit = out & 15
    result = (ram & ~0xffffffff) | out
    if name == 'ripple32':
        length = 73
        for i in range(1, 8):
            if shifted >> (4*i) & 1:
                offset = 32 + 4*i
                value = shifted >> (4*i) & 15
                result = (result & ~(15 << offset)) | (value << offset)
                length += 1
        return result, length
    if name == 'classify32':
        index = 0 if digit & 1 == 0 else 1 if digit & 3 == 1 else 2
        offset = 32 + 4*index
        value = digit >> (1 if index == 0 else 2)
        return (result & ~(15 << offset)) | (value << offset), (66, 68, 67)[index]
    if name == 'scan32':
        return (result & ~(15 << 32)) | (digit.bit_count() << 32), 71 + 4*digit.bit_length()
    raise ValueError(name)


def check():
    from collections import Counter
    from importlib.util import module_from_spec, spec_from_file_location
    from pathlib import Path

    if not __debug__:
        raise RuntimeError('Enable assertions')
    path = Path(lfsr.__file__).resolve().parents[1] / 'reference/ID4-3G/verify/id4.py'
    spec = spec_from_file_location('id4_reference', path)
    reference = module_from_spec(spec)
    spec.loader.exec_module(reference)
    lfsr.verify_period()
    report = {}
    for name, rom in ROMS.items():
        head = HEADS[name]
        cpu = reference.CPU()
        for _ in range(head):
            cpu.step(rom[cpu.pc])
        assert cpu.pc == head and cpu.state()[3] == 2
        period = 255 if name == 'shift8' else lfsr.PERIOD
        distribution = period_histograms()[name]
        assert sum(distribution.values()) == period
        histogram = Counter()
        branches = {}
        ram = 2
        for index in range(1, 4097):
            ram, length = transition(name, ram)
            for step in range(length):
                pc = cpu.pc
                assert (pc == head) == (step == 0)
                byte = rom[pc]
                cpu.step(byte)
                if 0xd0 <= byte < 0xf0:
                    outcomes = branches.setdefault(pc, [0, 0])
                    outcomes[cpu.pc != pc+1] += 1
            assert cpu.pc == head and cpu.state()[3] == ram, (name, index)
            mask = 255 if name == 'shift8' else lfsr.PERIOD
            assert (ram & mask == 2) == (index % period == 0)
            histogram[length] += 1
            if index == period:
                assert dict(histogram) == distribution
                first = cpu.state()
            if index == 2*period:
                assert cpu.state() == first
        assert histogram.keys() == distribution.keys()
        assert all(min(pair) > 0 for pair in branches.values())
        report[name] = dict(head=head, bytes=len(rom), cycles_per_period=CYCLE_PERIODS[name],
                            rounds=sum(histogram.values()), lengths=dict(sorted(histogram.items())),
                            fallthrough_taken=dict(sorted(branches.items())))
    return report


if __name__ == '__main__':
    import json

    print(json.dumps(check(), indent=2))
