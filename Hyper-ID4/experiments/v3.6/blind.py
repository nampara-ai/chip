import hashlib
import json
import random
from pathlib import Path


HERE = Path(__file__).resolve().parent
SEED = json.loads((HERE / "seeds.json").read_text(encoding="utf-8"))["blind"]
rng = random.Random(int(SEED, 16))
R, S, T, U = range(4)
ODD = (3, 5, 7, 9, 11, 13)
images = []


def op(code):
    def emit(x):
        assert 0 <= x < 16
        return code * 16 + x

    return emit


def pair(code):
    return lambda dst, src: op(code)(4 * dst + src)


def unary(code):
    return lambda dst: op(code)(4 * dst)


def relative(code):
    def emit(n):
        assert -8 <= n <= 7
        return op(code)(n % 16)

    return emit


add, sub, band, bor, xor = map(pair, range(1, 6))
inv, shl, shr = map(unary, range(6, 9))
li, mov, ld, st = op(9), pair(10), op(11), op(12)
bz, bc, jmp = map(relative, range(13, 16))


def slots(n):
    return rng.sample(range(16), n)


def init(s=0, t=0, u=0, r=0):
    code = []
    for dst, val in ((S, s), (T, t), (U, u)):
        if val:
            code.extend([li(val), mov(dst, R)])
    if r or code:
        code.append(li(r))
    return code


def cycle(*ops):
    return list(ops) + [jmp(-len(ops))]


def chain(*blocks):
    code = []
    home = 0
    for block in blocks[:-1]:
        code.extend(block)
        code.append(jmp(2))
        code.append(jmp(home - len(code)))
        home = len(code) - 1
    code.extend(blocks[-1])
    code.append(jmp(home - len(code)))
    return code


def emit(family, name, description, code, **metadata):
    assert 1 <= len(code) <= 256
    binary = bytes(code)
    for image in images:
        assert name != image["name"]
        assert binary.ljust(256, b"\0") != bytes.fromhex(image["hex"]).ljust(256, b"\0")
    images.append(dict(name=name, family=family, hex=binary.hex(), description=description, **metadata))


def short_loops():
    step, offset, port = rng.choice(ODD), rng.randrange(16), slots(1)[0]
    emit("pulse", "fractional_ticks", "Count phase carries in U and publish the phase.",
         init(step, 1, r=offset) + cycle(add(R, S), st(port), bc(2), jmp(2), add(U, T)),
         step=step, initial=offset, port=port)

    step = rng.choice(ODD)
    emit("pulse", "reverse_ticks", "Count borrow pulses downward in U.",
         init(step, 1) + cycle(sub(R, S), bc(2), sub(U, T)), step=step)

    peak = rng.randrange(6, 16)
    emit("wave", "triangle", "Walk between zero and the chosen peak, visiting each endpoint once.",
         init(1, peak) + [add(R, S), mov(U, R), xor(U, T), bz(2), jmp(-4),
                           sub(R, S), bz(2), jmp(-2), jmp(-8)], peak=peak)

    step = rng.choice((1, 15))
    emit("logic", "gray_encoder", "Convert a moving phase into reflected Gray code in T.",
         init(step) + cycle(add(R, S), mov(T, R), shr(T), xor(T, R)), step=step)

    word = rng.choice((3, 5, 7, 9, 11, 13, 14))
    emit("wave", "rotating_sum", "Rotate a four bit word left and integrate each new value in U.",
         init(1, r=word) + cycle(shl(R), bc(2), jmp(2), bor(R, S), add(U, R)), word=word)

    c = rng.choice(ODD)
    emit("recurrence", "stride_scramble", "Iterate five times the old phase plus an odd increment.",
         init(c) + cycle(mov(T, R), shl(R), shl(R), add(R, T), add(R, S)), increment=c)

    step = rng.choice(ODD)
    emit("recurrence", "double_integral", "Integrate a modular ramp twice in T and U.",
         init(step) + cycle(add(R, S), add(T, R), add(U, T)), step=step)

    a, b, port = rng.randrange(16), rng.choice(ODD), slots(1)[0]
    emit("recurrence", "fibonacci", "Publish successive modular Fibonacci sums.",
         init(b, r=a) + cycle(mov(T, R), add(R, S), mov(S, T), st(port)), initial=[a, b], port=port)

    offset = rng.randrange(16)
    emit("logic", "priority_encoder", "Isolate the least significant set bit of each phase in T.",
         init(1, r=offset) + cycle(add(R, S), mov(T, R), inv(T), add(T, S), band(T, R)), initial=offset)

    offset = rng.randrange(16)
    emit("logic", "serial_popcount", "Count set bits in U by shifting until the working copy reaches zero.",
         init(1, r=offset) + [add(R, S), mov(T, R), xor(U, U), shr(T), bc(2), jmp(2),
                               add(U, S), bor(T, T), bz(-8), jmp(-6)], initial=offset)

    mask, word = rng.choice((3, 9)), rng.randrange(1, 16)
    emit("logic", "feedback_shift", "Shift a test pattern and apply a feedback mask on outgoing ones.",
         init(mask, r=word) + cycle(shl(R), bc(2), jmp(2), xor(R, S)), mask=mask, initial=word)

    n = rng.randrange(3, 14)
    emit("pulse", "restoring_divider", "Emit a tick in U each time the phase reaches the divisor.",
         init(n, 1) + [sub(R, S), bc(4), add(R, S), add(R, T), jmp(-4), add(U, T), jmp(-6)], divisor=n)


def control():
    rise, run, k = rng.randrange(2, 6), 11, slots(1)[0]
    emit("wave", "raster_line", "Step a digital line with fractional error in R and vertical position in U.",
         init(rise, run) + chain([add(R, S), sub(R, T), bc(3), add(R, T), jmp(2)],
                                  [st(k), li(1), add(U, R), ld(k)]), rise=rise, run=run, scratch=k)

    duty, port = rng.randrange(2, 15), slots(1)[0]
    emit("wave", "pulse_width", "Hold an output high for the first duty phases out of sixteen.",
         init(1, u=duty) + cycle(add(T, S), mov(R, T), sub(R, U), bc(3), li(1), jmp(2), li(0), st(port)),
         duty=duty, port=port)

    rate, k = rng.choice(ODD), slots(1)[0]
    emit("wave", "phase_difference", "Compute the unsigned distance between two modular ramps.",
         init(1, u=rate) + cycle(add(T, S), ld(k), add(R, U), st(k), sub(R, T), bc(3), inv(R), add(R, S)),
         rate=rate, phase=k)

    step, k = rng.choice(ODD), slots(1)[0]
    emit("recurrence", "square_sequence", "Accumulate odd first differences to publish squares of a stepped ramp.",
         init(2 * step * step % 16, step * step % 16) + cycle(add(R, T), st(k), add(T, S), add(U, R)),
         step=step, port=k)

    a = rng.randrange(1, 16)
    emit("tables", "multiplication_table", "Scan rows of a modular multiplication table in R using repeated addition.",
         init(1, a) + [add(R, T), add(U, S), bz(2), jmp(-3), add(T, S), jmp(-5)], first_row=a)

    a, (k, port) = rng.choice(ODD), slots(2)
    emit("tables", "serial_product", "Multiply each successive input by a fixed odd factor in a countdown loop.",
         init(1, u=a) + chain([ld(k), add(R, S), st(k), mov(T, R), li(0)],
                               [bz(5), add(R, U), sub(T, S), bz(2), jmp(-3), st(port)]),
         factor=a, phase=k, port=port)

    n, (k, rem, q) = rng.randrange(2, 9), slots(3)
    emit("tables", "divmod", "Tabulate quotient and remainder by subtracting until a borrow occurs.",
         init(1, n) + chain([ld(k), add(R, S), st(k), xor(U, U)],
                             [sub(R, T), bc(3), add(R, T), jmp(3), add(U, S), jmp(-5)],
                             [st(rem), mov(R, U), st(q)]),
         divisor=n, phase=k, remainder=rem, quotient=q)

    m, (k, port) = rng.choice((6, 8, 9, 10, 12, 14, 15)), slots(2)
    emit("tables", "common_divisor", "Use repeated subtraction to tabulate the GCD of a constant and inputs one through fifteen.",
         init(1, u=m) + chain([ld(k), add(R, S), bz(2), jmp(2), li(1), st(k)],
                               [mov(T, U)], [sub(R, T), bz(5), bc(-2), add(R, T), sub(T, R), jmp(-5)],
                               [mov(R, T), st(port)]), operand=m, phase=k, port=port)

    k, port = slots(2)
    emit("tables", "parity_map", "Halve even inputs and triple odd inputs plus one modulo sixteen.",
         init(1) + chain([ld(k), add(R, S), st(k), mov(T, R), shr(R)],
                         [bc(2), jmp(5), mov(R, T), shl(R), add(R, T), add(R, S)], [st(port)]),
         phase=k, port=port)

    c, (k, port) = rng.randrange(1, 8), slots(2)
    emit("tables", "saturating_bias", "Add a positive bias to a phase and saturate at fifteen.",
         init(1, c) + cycle(ld(k), add(R, S), st(k), add(R, T), bc(2), jmp(2), li(15), st(port)),
         bias=c, phase=k, port=port)

    mask, (k, port) = rng.choice((3, 5, 6, 9, 10, 12)), slots(2)
    emit("logic", "mask_selector", "Merge two opposing ramps by selecting bits with complementary masks.",
         init(1, mask, 15 ^ mask) + chain([ld(k), add(R, S), st(k), band(R, T), st(port)],
                                          [ld(k), inv(R), band(R, U), mov(U, R)],
                                          [ld(port), bor(R, U), st(port), li(15 ^ mask), mov(U, R)]),
         mask=mask, phase=k, port=port)

    n, (k, port) = rng.randrange(4, 13), slots(2)
    emit("wave", "reset_on_match", "Reset a sawtooth to zero at an equality match and accumulate its area.",
         init(1, n) + chain([ld(k), add(R, S), mov(U, R), xor(U, T), bz(2), jmp(4)],
                             [li(0), st(k), mov(U, R), ld(port), add(R, U), st(port)]),
         period=n, phase=k, port=port)


def cascade(stages, condition):
    body = []
    home = 0
    for index, stage in enumerate(stages):
        body.extend(stage)
        if index + 1 < len(stages):
            body.append(condition(2))
        body.append(jmp(home - len(body)))
        home = len(body) - 1
    return body


def events():
    for n in (2, 5, 16):
        cells, step = slots(n), rng.choice(ODD)
        stages = [[ld(k), add(R, T if i == 0 else S), st(k)] for i, k in enumerate(cells)]
        emit("carry", f"packed_add_{n}", "Add an odd stride to a scattered unsigned word, low digit first.",
             init(1, step) + cascade(stages, bc), digits=cells, step=step)

    for base, n in ((10, 3), (7, 8), (12, 12)):
        cells = slots(n)
        stages = [[ld(k), add(R, S), bc(2), add(R, T), st(k)] for k in cells]
        emit("radix", f"base_{base}_up", "Increment digits by a biased add and propagate zero results.",
             init(17 - base, base) + cascade(stages, bz), base=base, digits=cells)

    for label, bases in (("clock", [10, 6, 10, 6, 12]), ("factorial", list(range(2, 12))),
                         ("irregular", [rng.randrange(3, 16) for _ in range(15)])):
        cells = slots(len(bases))
        stages = [[ld(k), sub(R, S), bc(2), li(b - 1), st(k)] for k, b in zip(cells, bases)]
        code = []
        home = 0
        for i, stage in enumerate(stages):
            code.extend(stage)
            if i + 1 < len(stages):
                code.extend([bc(2), jmp(2)])
            code.append(jmp(home - len(code)))
            home = len(code) - 1
        emit("borrow", f"{label}_down", "Count down through unequal digit ranges, reloading on borrow.",
             init(1) + code, bases=bases, digits=cells)

    mask, (a, b) = rng.choice((3, 5, 7, 10, 12)), slots(2)
    emit("event", "masked_timer", "Count phases that match a zero mask and propagate low digit overflow.",
         init(1, u=mask) + chain([add(T, S), mov(R, T), band(R, U), bz(2), jmp(2)],
                                 [ld(a), add(R, S), st(a), bc(2), jmp(2)], [ld(b), add(R, S), st(b)]),
         mask=mask, digits=[a, b])

    n, (a, k) = rng.randrange(3, 14), slots(2)
    emit("event", "nested_timer", "Advance a secondary divider on each primary wrap, then count matches.",
         init(1, u=n) + chain([ld(a), add(R, S), st(a), bz(2), jmp(2)],
                              [add(T, S), mov(R, T), xor(R, U), bz(2), jmp(2)],
                              [xor(T, T), ld(k), add(R, S), st(k)]), divisor=n, primary=a, port=k)

    step, (a, k) = rng.choice(ODD), slots(2)
    emit("event", "folded_output", "Publish the XOR of the two digits after each update of a byte counter.",
         init(step, u=1) + chain([ld(a), add(R, S), st(a), bc(2), jmp(4)],
                                [add(T, U), ld(a), xor(R, T), st(k)]), step=step, low=a, port=k)


def shift(cells):
    pairs = list(zip(cells[:-1], cells[1:]))[::-1]
    return [[x for src, dst in pairs[i:i + 3] for x in (ld(src), st(dst))] for i in range(0, len(pairs), 3)]


def history():
    a, b, c, scratch = slots(4)
    step = rng.choice(ODD)
    emit("history", "rolling_sum", "Keep the sum of the latest three Gray samples modulo sixteen in U.",
         init(step) + chain([add(T, S), mov(R, T), shr(R), xor(R, T), add(U, R), st(scratch)],
                            [ld(a), sub(U, R), ld(b), st(a), ld(c), st(b)], [ld(scratch), st(c)]),
         step=step, oldest_first=[a, b, c], scratch=scratch)

    port, *cells = slots(10)
    step = rng.choice(ODD)
    emit("history", "delayed_difference", "Subtract the current Gray sample from the sample nine rounds earlier.",
         init(step) + chain([add(T, S), mov(R, T), shr(R), xor(R, T), mov(U, R)],
                            [ld(cells[-1]), sub(R, U), st(port)], *shift(cells), [mov(R, U), st(cells[0])]),
         step=step, newest_first=cells, port=port)

    for mode, combine, n, tap in (("add", add, 7, 3), ("xor", xor, 15, 7)):
        cells, bias = slots(n), rng.choice(ODD)
        emit("history", f"lagged_{mode}", "Combine two delayed samples, add an odd bias, and shift the complete history.",
             init(u=bias) + chain([ld(cells[tap - 1]), mov(S, R), ld(cells[-1]), combine(R, S), add(R, U), mov(T, R)],
                                  *shift(cells), [mov(R, T), st(cells[0])]), newest_first=cells, taps=[tap, n], bias=bias)

    for rule in (90, 150):
        pool = slots(14)
        old, new = pool[:7], pool[7:]
        pattern = rng.sample(range(1, 16), 7)
        prefix = [x for k, value in zip(old, pattern) for x in (li(value), st(k))]
        blocks = []
        for i in range(7):
            blocks.append([ld(old[i - 1]), mov(S, R), ld(old[(i + 1) % 7]), xor(R, S)])
            if rule == 150:
                blocks.append([mov(S, R), ld(old[i]), xor(R, S)])
            blocks[-1].append(st(new[i]))
        blocks.extend([[ld(src), st(dst)] for src, dst in zip(new, old)])
        emit("cellular", f"ring_rule_{rule}", "Evolve four binary cellular rings in parallel with a synchronous update.",
             prefix + chain(*blocks), rule=rule, cells=old, buffer=new, initial=pattern)

    cells, step = slots(12), rng.choice(ODD)
    blocks = [[add(T, U), mov(R, T), st(cells[0])]]
    for prior, k in zip(cells, cells[1:]):
        blocks.extend([[ld(prior), shr(R), mov(S, R), ld(k), shr(R), add(R, S)], [st(k)]])
    emit("history", "smoothing_stages", "Cascade half weight filters with separate truncation of the two inputs.",
         init(u=step) + chain(*blocks), cells=cells, step=step)

    decay, k = rng.randrange(1, 5), slots(1)[0]
    emit("history", "peak_hold", "Store the larger of the current Gray sample and the decayed previous peak.",
         init(1, u=decay) + chain([add(T, S), mov(R, T), shr(R), xor(R, T), mov(U, R)],
                                  [ld(k), mov(S, R), li(decay), sub(S, R), bc(2), li(0)],
                                  [bc(2), jmp(2), mov(R, S), sub(R, U)],
                                  [bc(2), li(0), add(R, U), st(k), li(1), mov(S, R)]), decay=decay, port=k)


def wraparound():
    cells, bias = slots(16), [rng.choice(ODD) for _ in range(16)]
    code = []
    for i, k in enumerate(cells):
        code.extend([ld(k), mov(S, R), ld(cells[i - 1]), add(R, S), mov(T, R), shl(T), add(R, T), mov(S, R),
                     li(bias[i]), add(R, S), st(k), mov(S, R), shr(S), xor(R, S), add(U, R), mov(R, U)])
    assert len(code) == 256
    emit("wrap", "weighted_ring", "Sweep a ring in place with three times the neighbor sum plus bias and integrate Gray outputs.",
         code, cells=cells, bias=bias)

    cells, steps = slots(16) + slots(16), [rng.randrange(1, 16) for _ in range(32)]
    code = []
    for k, step in zip(cells, steps):
        code.extend([li(step), mov(S, R), ld(k), add(R, S), st(k), bc(2), jmp(2), add(U, S)])
    assert len(code) == 256
    emit("wrap", "overflow_bank", "Visit sixteen phase accumulators twice and sum the strides that overflow in U.",
         code, cells=cells, steps=steps)

    cells, masks = slots(16) + slots(16), [rng.choice(ODD) for _ in range(32)]
    code = []
    for k, mask in zip(cells, masks):
        code.extend([li(mask), mov(S, R), ld(k), shl(R), bc(2), xor(R, S), st(k), add(T, R)])
    assert len(code) == 256
    emit("wrap", "pattern_bank", "Inject masks on outgoing zeros while shifting a bank of test patterns and sum the samples.",
         code, cells=cells, masks=masks)

    cells = slots(16) + slots(9)
    code = [jmp(-4)]
    for i, k in enumerate(cells):
        code.extend([ld(k), mov(S, R), ld(cells[i - 1]), add(R, S), mov(T, R), shr(T), xor(R, T),
                     add(R, U), st(k), add(U, T)])
    code.extend([jmp(5), li(1), mov(S, R), add(U, S), jmp(2)])
    assert len(code) == 256
    emit("wrap", "split_prologue", "Increment U across the program boundary and sweep twenty five coupled Gray updates.",
         code, cells=cells)


def main():
    short_loops()
    control()
    events()
    history()
    wraparound()
    assert len(images) == 48
    payload = (json.dumps(images, indent=2) + "\n").encode("utf-8")
    (HERE / "blind.json").write_bytes(payload)
    print(hashlib.sha256(payload).hexdigest())


if __name__ == "__main__":
    main()
