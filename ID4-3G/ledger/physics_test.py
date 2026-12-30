import math
import random
import subprocess
import tempfile
from itertools import product
from fractions import Fraction as Q
from .backend import compile_c, layout
from .network import Circuit
from .physics import (DT, FF, STORAGE, VSS, VDD, VM, CORE, MEMORY_6, MEMORY_4_5, LINK,
                      Lane, Pins, ZERO, v7, cpu_pins, Fet, Branch, Equations, assemble)


def require(condition, *details):
    if not condition:
        raise AssertionError(details)


def near(actual, expected, scale=0, rel=6e-14):
    target = float(expected)
    if not math.isclose(actual, target, rel_tol=rel, abs_tol=float(scale)*rel):
        raise AssertionError((actual, target, scale, rel))


def run(exe, mode, source):
    process = subprocess.run([exe, mode], input=source, text=True, capture_output=True)
    require(process.returncode == 0, mode, process.returncode, process.stderr)
    return process.stdout.splitlines()


def device_cases():
    generator = random.Random(470325)
    for matched,p,w in product((True, False), (1, -1), range(1,16)):
        m = v7(p,w,matched)
        cases = [Pins(0,1,0), Pins(1,0,0), Pins(1,1,0), Pins(1,0,1),
                 Pins(p*m.threshold,p,0), Pins(p*m.threshold,0,p), Pins(p,0,0),
                 Pins(p,Q(p,4),0), Pins(p,0,Q(p,4))]
        cases += [Pins(*(p*Q(generator.randint(-4,20),16) for _ in range(4))) for _ in range(15)]
        for i,v in enumerate(cases):
            f = Q((i+2)%5,4)
            yield matched,w,m,v,m.channel_by_drop(v,f)


def devices(exe):
    lines, expected = [], []
    prev = None
    for matched,w,m,v,c in device_cases():
        z = m.evaluate(v)
        disp, total = z.transient(prev)
        prev = z
        field = c.field if c.field is not None else -m.p*math.inf
        speed = c.speed if c.speed is not None else math.inf
        args = (m.p, w, int(matched), *(float(x).hex() for x in (*v, c.xi)))
        lines.append(' '.join(map(str, args)))
        gradient = tuple(x for row in (z.d_charge or (ZERO,)*4) for x in row)
        expected.append(((z.region, z.swapped, z.d_charge is not None), (
            ('geometry', (m.width, m.length, m.oxide, m.mobility, m.threshold, m.cox, m.cg, m.k), 0),
            ('drive', (z.overdrive, z.eta), 1), ('gain_heat', (z.gm, z.gds, z.heat), m.k),
            ('dc', z.dc, m.k), ('charge', z.charge, m.cg), ('d_id', z.d_id, m.k),
            ('d_charge', gradient, m.cg), ('displacement', disp, m.cg/DT), ('total', total, m.k+m.cg/DT),
            ('voltage', (c.voltage,), 1), ('inversion', (c.inversion,), m.cox),
            ('field', (field,), 1/m.length), ('speed', (speed,), m.mobility/m.length),
            ('oxide', (c.oxide_gradient,), 1/m.oxide))))
    result = run(exe, 'physical', '\n'.join(lines)+'\n')
    scalars = 0
    charge_error = current_error = imbalance = VSS
    for case, (row, (status, groups)) in enumerate(zip(result, expected, strict=True)):
        tokens = row.split()
        require(tuple(map(int, tokens[:3])) == status, lines[case], tokens[:3], status)
        actual = iter(map(float.fromhex, tokens[3:]))
        for name, values, scale in groups:
            measured = tuple(next(actual) for _ in values)
            for actual_value, target in zip(measured, values, strict=True):
                try:
                    near(actual_value, target, scale)
                except AssertionError as failure:
                    raise AssertionError((lines[case], name, failure.args)) from failure
                scalars += 1
            if name == 'charge':
                charge_error = max(charge_error, abs(sum(map(Q.from_float, measured))))
            if name == 'total':
                currents = tuple(map(Q.from_float, measured))
                imbalance = max(imbalance, abs(sum(currents)))
                current_error = max(current_error, *(abs(x-y) for x,y in zip(currents, values, strict=True)))
        require(next(actual, None) is None, case)
    return dict(c_device_cases=len(expected), c_device_scalars=scalars,
                c_max_charge_imbalance_C=float(charge_error), c_max_total_current_imbalance_A=float(imbalance),
                c_max_total_current_error_A=float(current_error))


def timing(exe):
    ticks = [*range(2000), *(2**64-1-i for i in range(0, 1001, 9))]
    result = run(exe, 'timing', ''.join(f'{step}\n' for step in ticks))
    lanes = (MEMORY_6, MEMORY_4_5,
             Lane(MEMORY_6.rate, MEMORY_6.slew, '10011'), Lane(MEMORY_4_5.rate, MEMORY_4_5.slew, '10011'))
    phases = [tuple(lane.phase(i, 7) for lane in lanes) for i in range(7)]
    link = Lane(LINK.rate, LINK.slew, '11010')
    worst = VSS
    for step, row in zip(ticks, result, strict=True):
        time = step*DT
        bus = cpu_pins(step, 0x5a, 0xa5)
        core = CORE.at(time)
        strobe = tuple(lane.at(time) for lane in phases[step % 7])
        tx = link.at(time)
        expected = (*bus, VDD, VSS, VM, core, core, *strobe, LINK.at(time), tx, 1-tx, tx, 1-tx)
        n, seconds, *pins = row.split()
        require(int(n) == step, step)
        near(float.fromhex(seconds), time, rel=5e-16)
        for actual, value in zip(pins, expected, strict=True):
            volts = float.fromhex(actual)
            near(volts, value, 1, rel=3e-16)
            worst = max(worst, abs(Q.from_float(volts)-value))
    return dict(c_timing_ticks=len(ticks), c_max_pin_error_V=float(worst))


def miniature():
    circuit = Circuit('analog_probe')
    gate = circuit.input('gate')
    a, b, c, d = circuit.bus(4)
    devices = [(1, 2, a, gate, circuit.lo), (-1, 3, a, gate, circuit.hi),
               (1, 1, b, b, a), (-1, 2, c, a, b), (1, 4, d, c, d), (-1, 1, b, b, b)]
    for p,w,dr,g,s in devices:
        circuit.mos(p,dr,g,s,w)
    edges = [(a,b,1,0),(b,c,2,0),(a,c,0,1800),(c,d,0,1200),(d,circuit.lo,2,0)]
    for i,j,cap,r in edges:
        if cap:
            circuit.cap(i,j,cap)
        if r:
            circuit.resistor(i,j,r)
    code, ids = layout(circuit)
    return code, (circuit,ids,devices,edges)


def nodal(exe, matched, custom=None):
    from tools.id4 import Net
    info, *labels = run(exe, 'labels', '')
    n,internal,devices,slots = map(int,info.split())
    ids = {name:i for i,name in enumerate(labels)}
    require(n == len(labels) == len(ids))
    if custom:
        circuit, index, raw, edges = custom
        require(index == ids and devices == len(raw))
    else:
        circuit = Net()
        _,order,fill = circuit.layout()
        require(ids==order and slots==sum(map(len,fill)))
        raw = [(p,w,d,g,s) for p,d,g,s,w,_ in circuit.fets]
        edges = []
        require(internal==1003 and devices==2626 and labels[internal:]==circuit.pins, info)
    loads = [VSS]*n
    fets = []
    for (p,w,d,g,s),row in zip(raw,run(exe,'devices',''),strict=True):
        sign,width,length,*pins = row.split()
        require((int(sign),float.fromhex(width),float.fromhex(length),*map(int,pins))==(p,w,1,ids[d],ids[g],ids[s]),row)
        for node in (d,s):
            if ids[node]<internal:
                loads[ids[node]] += w*STORAGE
        fets.append(Fet(v7(p,w,matched),ids[g],ids[d],ids[s],internal+(p<0)))
    branches = [Branch(i,internal,value) for i,value in enumerate(loads) if value]
    branches.extend(Branch(ids[i],ids[j],cap*FF,Q(1,r) if r else VSS) for i,j,cap,r in edges)
    def vector(k):
        values = [Q((i*17+k)%33,32) for i in range(n)]
        values[internal:internal+2] = VSS,VDD
        return tuple(values)
    v0, v1 = vector(5),vector(23)
    old = assemble(fets,branches,v0)
    new = assemble(fets,branches,v1,old)
    for z in old,new:
        require(sum(z.charge)==0 and sum(z.current)==0)
    if custom:
        adapter = Equations.from_circuit(circuit,matched)
        prev = None
        order = [ids[node] for node in adapter.labels]
        for voltages, point in ((v0,old),(v1,new)):
            prev = adapter.evaluate(dict(zip(labels,voltages,strict=True)),prev)
            require(prev.charge==tuple(point.charge[i] for i in order))
            require(prev.current==tuple(point.current[i] for i in order))
            require(prev.dissipation==point.dissipation)
            require({(order[i],order[j]):y for (i,j),y in prev.jacobian.items()}==point.jacobian)
    source = ' '.join(float(x).hex() for x in v0+v1)
    rows = iter(run(exe,'matched' if matched else 'nominal',source))
    jac = new.jacobian
    exact = {(i, j): y for (i, j), y in jac.items() if i < internal and j < internal and y}
    def entry(i, j, value):
        near(value, exact.pop((i, j), VSS)*1000, 1, rel=5e-13)
    for i in range(n):
        load, prev, charge, residual, diag = map(float.fromhex, next(rows).split())
        near(load, loads[i]/FF, rel=2e-13)
        near(prev, old.charge[i]/FF, 1, rel=5e-13)
        near(charge, new.charge[i]/FF, 1, rel=5e-13)
        near(residual, new.current[i]*1000, 1, rel=5e-13)
        if i < internal:entry(i, i, diag)
    last = (-1, -1)
    for _ in range(slots):
        left, right, upper, lower = next(rows).split()
        i, j = int(left), int(right)
        require(0 <= i < j < internal and last < (i,j), last, i, j)
        if not custom:require(j in fill[i], i, j)
        last = i, j
        entry(i, j, float.fromhex(upper))
        entry(j, i, float.fromhex(lower))
    require(not exact, len(exact))
    heat, norm = map(float.fromhex, next(rows).split())
    near(heat, new.dissipation*1000, rel=2e-13)
    near(norm, max(map(abs, new.current[:internal]))*1000)
    dx = [Q.from_float(float.fromhex(next(rows))) for _ in range(internal)]
    require(next(rows, None) is None, n)
    error = list(new.current[:internal])
    bound = list(map(abs, error))
    for (i, j), y in jac.items():
        if i < internal and j < internal:
            error[i] += y*dx[j]
            bound[i] += abs(y*dx[j])
    backward = max(abs(e)/b if b else abs(e) for e, b in zip(error, bound, strict=True))
    require(backward < Q(1, 10**12), float(backward), n)
    return dict(devices=devices, unknowns=internal, jacobian_entries=internal+2*slots,
                matched=matched, max_row_backward_error=float(backward))


def compare():
    with tempfile.TemporaryDirectory() as tmp:
        exe = compile_c(None, tmp, 'ledger/probe.c')
        result = devices(exe)
        result.update(timing(exe))
        systems = [nodal(exe, matched) for matched in (True, False)]
        code, custom = miniature()
        tiny = compile_c(code, tmp, 'ledger/probe.c')
        systems.extend(nodal(tiny, matched, custom) for matched in (True, False))
        result['assemblies'] = systems
        return result
