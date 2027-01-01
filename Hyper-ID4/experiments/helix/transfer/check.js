"use strict";

const H = require("../web/helix.js");
const {createHash} = require("node:crypto");
const {isDeepStrictEqual: same} = require("node:util");

const series = (n, f) => Array.from({length: n}, (_, i) => f(i));
const json = x => JSON.stringify(x, (_, v) => typeof v === "bigint" ? String(v) : v);
const hash = x => createHash("sha256").update(json(x)).digest();
const digest = x => hash(x).toString("hex");
const pulse = node => ({node, event: "pulse"});

function sample(seed, index) {
  let block = 0, pool, offset = 32;
  const pick = n => {
    if (offset === 32) {
      pool = hash(["helix-relays-v1", seed, index, block++]);
      offset = 0;
    }
    const x = pool.readUInt32LE(offset);
    offset += 4;
    return x % n;
  };
  const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const nodes = [], blocks = [], parts = [], bundles = [];
  const make = (width, controls, q, age) => {
    const id = nodes.length, slots = shuffle(series(width, i => i));
    const pairs = series(width / 2, i => slots.slice(2*i, 2*i+2));
    blocks.push(pairs);
    const rows = controls.map(([delay, next, emit]) => {
      const matrix = series(width, () => Array(width+1).fill(0));
      for (const [a,b] of pairs) {
        matrix[a][a] = 1 + 2*pick(8);
        matrix[a][b] = 1 + 2*pick(8);
        matrix[b][a] = 1 + 2*pick(8);
        matrix[b][b] = 2*pick(8) + (pick(6) === 0 ? 1 : 0);
        matrix[a][width] = pick(16);
        matrix[b][width] = pick(16);
      }
      return {delay, next, emit, matrix};
    });
    nodes.push({kind:"machine", width, rows});
    const pulses = (1n << BigInt(64 + pick(180))) + BigInt(pick(500));
    parts.push({q, age, x: series(width, () => pick(16)), pulses, rounds: pulses + 1001n});
    return id;
  };
  const rings = series(1 + index%2, r => {
    const mod = [4,6,10,15][(index+r)%4];
    const scale = index%3 === 0 ? 1000000 : 1;
    const age = 1 + pick(2);
    const groups = series(3 + pick(4), g => {
      const unit = g === 0 ? 1 : scale;
      const gaps = [(8+pick(6))*unit, (15+pick(8))*unit];
      const ids = series(2+pick(2), j => {
        const width = g === 0 && j === 0 ? 16 : 2+2*pick(4);
        const a = (3+pick(4))*unit, b = (6+pick(7))*unit;
        return make(width, [
          [gaps[0]-a,4,true], [gaps[1]-b,4,true], [a,0,false],
          [b,1,false], [1000000000,4,false]
        ], g ? 4 : 2, g ? pick(1000) : age);
      });
      return {gaps, ids};
    });
    const quiet = make(0, [[1000000000,0,false]], 0, pick(1000));
    const ids = groups.flatMap(g => g.ids).concat(quiet);
    const divisors = [2,3,4,5,6,10,15].filter(d => mod%d === 0);
    const divisor = () => divisors[pick(divisors.length)];
    const add = (from, to, action, every=1, phase=0, layer=1) =>
      bundles.push({layer, wire:{from,to,action,every,phase,event:"pulse"}});
    groups.forEach((g,i) => {
      const dst = groups[(i+1)%groups.length];
      const [left,right,third] = g.ids;
      g.gates = [right,third].filter(id => id !== undefined).map((src,j) => {
        const every = j ? mod : divisor();
        return {src,every,phase:pick(every),mode:1-j};
      });
      for (const id of dst.ids) {
        add(left,id,{op:"goto",value:2},1,0,0);
        for (const v of g.gates)
          add(v.src,id,{op:"goto",value:2+v.mode},v.every,v.phase,2-v.mode);
        const digit = pick(nodes[id].width);
        add(left,id,{op:"add",digit,value:1+2*pick(8)});
        add(right,id,{op:"xor",digit,value:[1,2,4,5,6,9,10,12,13,14][pick(10)]});
        const from = ids[pick(ids.length-1)], every = divisor();
        const op = ["add","set","xor"][pick(3)];
        add(from,id,{op,digit:pick(nodes[id].width),value:pick(16)},every,pick(every));
      }
      if (i === groups.length-1) add(left,quiet,{op:"goto",value:0});
    });
    return {ids,groups,quiet,mod};
  });
  const pos = shuffle(series(nodes.length, i => i));
  const remap = array => {
    const out = [];
    pos.forEach((id,i) => out[id] = array[i]);
    return out;
  };
  for (const ring of rings) {
    ring.ids = ring.ids.map(i => pos[i]);
    ring.quiet = pos[ring.quiet];
    for (const group of ring.groups) {
      group.ids = group.ids.map(i => pos[i]);
      for (const v of group.gates) v.src = pos[v.src];
    }
  }
  const wires = shuffle(bundles).sort((a,b) => a.layer-b.layer).map(({wire:w}) =>
    ({...w,from:pos[w.from],to:pos[w.to]}));
  const spec = {nodes:remap(nodes),wires};
  const start = {
    t:(1n<<290n) + BigInt(pick(65536)), parts:remap(parts),
    counts:wires.map(() => (1n<<87n)+BigInt(pick(10000))),
    calls:735n, clocks:58191n
  };
  const bits = [96,257,1023,2047,3071,4095][Math.floor(index/2)%6];
  const wide = (1n<<BigInt(bits)) + (1n<<BigInt(bits-19)) + BigInt(pick(1000000000));
  return {spec,start,rings,blocks:remap(blocks),wide};
}

function calendar({spec,rings}, s) {
  const first = new Map();
  const traces = [];
  for (const {ids,groups,mod} of rings) {
    let mode = 0, now = -s.parts[groups[0].ids[0]].age, entry;
    const events = [];
    for (let lap=1; lap<=mod+1; lap++) {
      const active = (src,d,p) => (s.parts[src].pulses + BigInt(lap+p)) % BigInt(d) === 0n;
      for (const group of groups) {
        for (const id of group.ids) {
          const row = 2+mode;
          events.push({at:now+spec.nodes[id].rows[row].delay,ids:[id],row,wires:[]});
        }
        now += group.gaps[mode];
        if (lap === 1) for (const id of group.ids) first.set(id, BigInt(now));
        const wires = [];
        spec.wires.forEach((w, i) => {
          if (group.ids.includes(w.from) && active(w.from,w.every,w.phase)) wires.push(i);
        });
        events.push({at:now,ids:group.ids,row:mode,wires});
        mode = 0;
        for (const g of group.gates) if (active(g.src,g.every,g.phase)) mode = g.mode;
      }
      if (lap === 1) entry = now;
    }
    const lead = events.filter(e => e.at <= entry);
    const loop = events.filter(e => e.at > entry).map(e => ({...e,at:e.at-entry}));
    traces.push({ids,lead,loop,entry:BigInt(entry),period:BigInt(now-entry)});
  }
  return {traces,first};
}

function iterate(x, step, n) {
  const path = [], index = new Map();
  while (BigInt(path.length) < n) {
    if (index.has(x)) {
      const start = index.get(x);
      return path[start + Number((n-BigInt(start)) % BigInt(path.length-start))];
    }
    index.set(x,path.length);
    path.push(x);
    x = step(x);
  }
  return x;
}

function digits(x, pairs, operations, n) {
  for (const [a,b] of pairs) {
    const step = key => {
      let u = key >> 4, v = key & 15;
      for (const op of operations) {
        if (op.matrix) {
          const m = op.matrix;
          const next = i => (m[i][a]*u + m[i][b]*v + m[i][x.length]) % 16;
          [u,v] = [next(a),next(b)];
        } else {
          const apply = d => op.op === "set" ? op.value :
            op.op === "xor" ? d ^ op.value : (d+op.value) % 16;
          if (op.digit === a) u = apply(u);
          if (op.digit === b) v = apply(v);
        }
      }
      return 16*u+v;
    };
    const key = iterate(16*x[a]+x[b], step, n);
    x[a] = key >> 4;
    x[b] = key & 15;
  }
}

function oracle({spec,blocks}, {traces,first}, s, dt, watch) {
  const state = structuredClone(s), hitTime = watch && first.get(watch.node);
  const hit = hitTime !== undefined && hitTime <= dt ?
    {...watch,t:s.t+hitTime,lanes:[]} : null;
  const elapsed = hit ? hitTime : dt;
  state.t += elapsed;
  for (const {ids,lead,loop,entry,period} of traces) {
    function play(events, span, n) {
      if (!n || !span) return;
      const ops = [], since = [];
      for (const i of ids) {
        ops[i] = [];
        since[i] = -state.parts[i].age;
      }
      for (const e of events) {
        if (e.at > span) continue;
        for (const id of e.ids) {
          const p = state.parts[id], row = spec.nodes[id].rows[e.row];
          p.q = row.next;
          since[id] = e.at;
          p.rounds += n;
          if (row.emit) p.pulses += n;
          ops[id].push(row);
        }
        for (const k of e.wires) {
          const {to,action} = spec.wires[k];
          state.counts[k] += n;
          if (action.op === "goto") {
            state.parts[to].q = action.value;
            since[to] = e.at;
          } else ops[to].push(action);
        }
      }
      for (const i of ids) {
        const p = state.parts[i];
        p.age = Number(span)-since[i];
        digits(p.x,blocks[i],ops[i],n);
      }
    }
    play(lead,elapsed < entry ? elapsed : entry,1n);
    if (elapsed > entry) {
      play(loop,period,(elapsed-entry)/period);
      play(loop,(elapsed-entry)%period,1n);
    }
  }
  return {state,hit};
}

function command(state, id, action) {
  const p = state.parts[id], j = action.digit, v = action.value;
  switch (action.op) {
    case "goto": p.q = v; p.age = 0; break;
    case "set": p.x[j] = v; break;
    case "add": p.x[j] = (p.x[j]+v) & 15; break;
    case "xor": p.x[j] ^= v; break;
    default: throw Error("Unknown operation");
  }
}

function literal({spec}, s, dt, watch) {
  const state = structuredClone(s);
  while (state.t < s.t+dt) {
    state.t++;
    const marks = new Set();
    state.parts.forEach((p,i) => {
      const row = spec.nodes[i].rows[p.q];
      if (++p.age !== row.delay) return;
      const x = [...p.x,1];
      p.x = row.matrix.map(r => r.reduce((sum,c,j) => sum+c*x[j],0) & 15);
      p.q = row.next;
      p.age = 0;
      p.rounds++;
      if (row.emit) {
        marks.add(i);
        p.pulses++;
      }
    });
    spec.wires.forEach((w,k) => {
      if (!marks.has(w.from)) return;
      if ((state.parts[w.from].pulses + BigInt(w.phase)) % BigInt(w.every)) return;
      command(state,w.to,w.action);
      state.counts[k]++;
    });
    if (watch && marks.has(watch.node))
      return {state,hit:{node:watch.node,event:"pulse",t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}

function corrupt(proof) {
  const queue = [proof];
  for (const value of queue) {
    if (Array.isArray(value) && value.length) {
      value.pop();
      return;
    }
    if (value && typeof value === "object") queue.push(...Object.values(value));
  }
  throw Error("Missing certificate array");
}

function run(seed, index) {
  const data = sample(seed,index), {spec,start,rings,wide} = data;
  const record = {index,input:digest(data),nodes:spec.nodes.length,wires:spec.wires.length,
    checks:0,errors:[]};
  const answers = [];
  let stage = "setup";
  const compare = (label,actual,expected) => {
    stage = label;
    record.checks++;
    if (!same(actual,expected)) record.errors.push({stage,actual,expected});
  };
  const probe = (label,fn) => {
    stage = label;
    try { return fn(); }
    catch (e) { record.errors.push({stage,error:e.name,message:e.message}); }
  };
  probe(stage, () => {
    const cal = calendar(data,start);
    const plan = H.compile(structuredClone(spec));
    const law = plan.feedback(structuredClone(start));
    compare("feedback acceptance",law.info().accepted,true);
    const runners = {auto:plan};
    if (law.info().accepted) {
      runners.feedback = law;
      probe("proof",() => {
        const original = law.proof(), claim = structuredClone(original), pristine = structuredClone(original);
        const copy = plan.verifyFeedback(structuredClone(start),claim);
        compare("proof acceptance",copy.info().accepted,true);
        if (copy.info().accepted) runners.import = copy;
        corrupt(original);
        compare("builder copy",law.proof(),pristine);
        corrupt(claim);
        compare("import copy",copy.proof(),pristine);
        let rejected = false;
        try { plan.verifyFeedback(structuredClone(start),structuredClone(claim)); }
        catch { rejected = true; }
        compare("truncated certificate",rejected,true);
      });
    }
    const observation = (label,s,t,watch,expected) => {
      answers.push([label,t,watch,expected]);
      for (const [name,runner] of Object.entries(runners)) {
        const key = name + "/" + label;
        probe(key,() => {
          const input = structuredClone(s);
          const {state,hit} = runner.advance(input,t,structuredClone(watch));
          compare(key,{state,hit},expected);
          compare(key+"/input",input,s);
        });
      }
    };
    const check = (label,t,watch,shallow=false) => {
      const expected = oracle(data,cal,start,t,watch);
      if (shallow) compare("literal/"+label,expected,literal(data,start,t,watch));
      observation(label,start,t,watch,expected);
    };
    const g = rings[0].groups[0], w = pulse(g.ids.at(-1)), f = cal.first.get(w.node);
    const {entry,period} = cal.traces[0];
    check("zero",0n,w,true);
    check("before",f-1n,w,true);
    check("on",f,w,true);
    check("after",f+1n,w,true);
    check("continued",f+1n,undefined,true);
    check("closure",entry+period,undefined,index%3 !== 0);
    check("lap tail",entry+2n*period-1n,undefined,index%3 !== 0);
    check("wide",wide);
    check("silent",wide,pulse(rings.at(-1).quiet));
    check("late watch",wide,pulse(rings.at(-1).groups.at(-1).ids[0]));
    const aligned = structuredClone(start);
    aligned.t += 1n<<400n;
    aligned.calls += 400n;
    aligned.clocks += 8888n;
    aligned.counts = aligned.counts.map(c => c+301n);
    for (const p of aligned.parts) {
      p.x = p.x.map(d => (d+4)%16);
      p.pulses += 60n;
      p.rounds += 61n;
    }
    observation("compatible",aligned,wide+17n,undefined,oracle(data,cal,aligned,wide+17n));
    const displaced = structuredClone(start);
    displaced.parts[g.ids[0]].age--;
    observation("age",displaced,49n,w,literal(data,displaced,49n,w));
    const shifted = structuredClone(start);
    shifted.parts[g.ids[1]].pulses++;
    observation("selector",shifted,72n,undefined,literal(data,shifted,72n));
    const target = rings[0].groups[1].ids[0];
    const digit = spec.wires.find(v => v.from === g.ids[1] && v.to === target &&
      v.every === 1 && v.action.op === "xor").action.digit;
    const intervene = (label,source,id,action) => {
      const next = structuredClone(source);
      command(next,id,action);
      probe(label,() => {
        const arg = structuredClone(source);
        compare(label,plan.edit(arg,id,action),next);
        compare(label+"/input",arg,source);
      });
      return next;
    };
    const low = intervene("low edit",start,target,{op:"xor",digit,value:1});
    observation("low",low,43n,undefined,literal(data,low,43n));
    const boundary = literal(data,start,f).state;
    const changed = intervene("restart edit",boundary,target,{op:"goto",value:1});
    observation("restart",changed,52n,undefined,literal(data,changed,52n));
    observation("restart watch",changed,52n,pulse(target),literal(data,changed,52n,pulse(target)));
    compare("input integrity",digest(data),record.input);
  });
  record.observations = answers.length;
  record.expected = digest(answers);
  if (record.errors.length) record.case = data;
  return record;
}

if (process.argv.length !== 3 || !process.argv[2]) {
  console.error("Usage: node transfer/check.js SEED");
  process.exitCode = 2;
} else {
  const seed = process.argv[2];
  const records = series(48,i => {
    try { return run(seed,i); }
    catch (e) { return {index:i,checks:0,observations:0,errors:[
      {stage:"case",error:e.name,message:e.message}]}; }
  });
  const failed = records.filter(r => r.errors.length).map(r => r.index);
  const total = key => records.reduce((n,r) => n+r[key],0);
  const report = {protocol:"helix-relays-v1",seed,development:seed === "development",
    graphs:records.length,observations:total("observations"),checks:total("checks"),failed,records};
  console.log(json(report));
  if (failed.length) process.exitCode = 1;
}
