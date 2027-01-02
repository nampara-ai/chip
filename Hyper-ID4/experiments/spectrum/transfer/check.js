"use strict";

const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const S = require("../web/spectrum.js");
const seed = process.argv[2];
if (require.main===module && (process.argv.length !== 3 || !/^(development|[a-fA-F0-9]{32})$/.test(seed)))
  throw new Error("usage: node transfer/check.js <32 hex seed>");

const encode = x => JSON.stringify(x, (k,v) => typeof v === "bigint" ? v+"n" : v);
const hash = x => createHash("sha256").update(encode(x)).digest("hex");
const vec = (n,f) => Array.from({length:n},(_,i) => f(i));
const identity = n => vec(n,i => vec(n,j => +(i === j)));
const multiply = (a,b) => a.map(r =>
  vec(b[0].length,j => r.reduce((s,x,i) => s+x*b[i][j],0)&15));

function panel(index, depths, seed) {
  let counter = 0;
  const draw = n => parseInt(hash(["spectrum-transfer-1",seed.toLowerCase(),index,counter++]).slice(0,8),16)%n;
  const odd = () => 1+2*draw(8);
  const k = depths.length;
  const w = k+depths.reduce((a,b) => a+b,0);
  const h = w-k;
  const stages = depths.map((d,i) => vec(d,j => k+depths.slice(0,i).reduce((a,b) => a+b,0)+j));
  const u = identity(w), v = identity(w);
  for (let t=0; t<6*h; ++t) {
    const a = k+draw(h), b = k+(a-k+1+draw(h-1))%h, c = odd();
    u[a] = u[a].map((x,i) => (x+c*u[b][i])&15);
    for (const r of v) r[b] = (r[b]-c*r[a])&15;
  }
  for (let i=w-1; i>0; --i) {
    const j = draw(i+1);
    [u[i],u[j]] = [u[j],u[i]];
    for (const r of v) [r[i],r[j]] = [r[j],r[i]];
  }
  assert.deepEqual(multiply(u,v),identity(w));
  const ports = vec(k,i => u.findIndex(r => r[i] === 1));
  for (const i of ports) {
    assert.equal(u[i].reduce((a,b) => a+b),1);
    assert.equal(v.reduce((s,r) => s+r[i],0),1);
  }
  const n = 3+index%2;
  const rows = vec(n,t => {
    const a = vec(w,() => Array(w).fill(0));
    for (let i=0; i<k; ++i) {
      const lane = [i,...stages[i]];
      for (const r of lane) for (const c of lane) a[r][c] = draw(8)*2;
      a[i][lane.at(-1)] = 2*odd()&15;
      for (let j=1; j<lane.length; ++j) a[lane[j]][lane[j-1]] = odd();
    }
    return {delay:1+draw(5),emit:t!==1,next:(t+1)%n,a,b:vec(w,() => draw(16))};
  });
  rows[0].b[ports[0]] |= 1;
  const divisors = [41,43,47,53];
  const wires = [];
  ports.forEach((digit,i) => {
    const every = divisors[i];
    for (const op of (i+index)%2 ? ["xor","add"] : ["add","xor"])
      wires.push({from:0,to:0,event:"pulse",every,action:{digit,op,value:op==="add"?odd():[3,5,6,9,10,12][draw(6)]}});
  });
  const x = vec(w,() => draw(16));
  const pulses = 10n**23n+BigInt(draw(4096));
  const start = {t:0n,counts:wires.map(() => 0n),calls:0n,clocks:0n,
    parts:[{q:0,age:0,x,rounds:pulses+23n,pulses}]};
  const lap = rows.reduce((s,r) => s+r.delay,0);
  let count = 60+draw(100);
  while ((pulses+BigInt(count*(n-1)+1))%41n===0n) count++;
  const near = BigInt(count*lap+rows[0].delay+rows[1].delay);
  let laps = 10n**BigInt(80+13*index)+BigInt(draw(65536));
  const target = BigInt(divisors[index%k]);
  while ((pulses+(laps-1n)*BigInt(n-1)+1n)%target) laps++;
  const far = laps*BigInt(lap)+
    BigInt([0,rows[0].delay,lap-1][index%3]);
  return [0,8,1].map(gain => {
    const physical = rows.map(({a,b,delay,emit,next},t) => {
      const m = structuredClone(a);
      if (t===1) stages.forEach(([first],i) => m[first][(i+k-1)%k] = gain);
      const linear = multiply(multiply(u,m),v);
      const back = multiply(multiply(v,linear),u);
      assert.deepEqual(back,m);
      for (let i=0; i<w; ++i) for (let j=i; j<w; ++j) assert.equal(back[i][j]&1,0);
      return {delay,emit,next,matrix:linear.map((r,i) => [...r,b[i]])};
    });
    return {index,gain,ports,start,near,far,spec:{nodes:[{kind:"machine",width:w,rows:physical}],wires}};
  });
}

function reference({spec,start},dt,fill=0) {
  const {width,rows} = spec.nodes[0];
  const lap = BigInt(rows.reduce((a,b) => a+b.delay,0));
  const discard = dt/lap-BigInt(4*width);
  const skip = dt>1000000n && discard>0n ? discard : 0n;
  const s = structuredClone(start), p = s.parts[0];
  s.t += dt;
  p.rounds += skip*BigInt(rows.length);
  p.pulses += skip*BigInt(rows.filter(r => r.emit).length);
  if (skip) p.x.fill(fill);
  s.counts = spec.wires.map(({every}) => p.pulses/BigInt(every)-start.parts[0].pulses/BigInt(every));
  let left = Number(dt-skip*lap);
  while (left >= rows[p.q].delay) {
    const r = rows[p.q];
    left -= r.delay;
    p.rounds++;
    p.q = r.next;
    p.x = r.matrix.map(a => p.x.reduce((s,x,i) => s+x*a[i],a[width])&15);
    if (!r.emit) continue;
    p.pulses++;
    spec.wires.forEach(({action:{digit,op,value},every},i) => {
      if (p.pulses%BigInt(every)) return;
      s.counts[i]++;
      p.x[digit] = op==="xor" ? p.x[digit]^value : (p.x[digit]+value)&15;
    });
  }
  p.age = left;
  return s;
}

const profiles = [[1,1,1],[1,2,2],[1,2,3],[1,1,2,2],[2,2,2,2],[3,3,3,3]];

module.exports = {panel,profiles,reference};

if (require.main===module) {
  const ledger = [];
  const digest = state => hash([state.t,state.counts,state.calls,state.clocks,
    state.parts.map(p => [p.q,p.age,p.x,p.rounds,p.pulses])]);
  const inspect = (log,field,result,expected) => {
    log[field] = digest(result.state);
    assert.deepEqual(result.state,expected);
    assert.equal(result.hit,null);
  };
  for (const [index,depths] of profiles.entries()) {
    let baseline;
    for (const c of panel(index,depths,seed)) {
      const {gain,spec,start,near,far,ports} = c;
      const rec = {index,gain,input:hash({spec,start,near,far}),status:"error"};
      ledger.push(rec);
      try {
        const short = reference(c,near), long = reference(c,far,0);
        assert.deepEqual(long,reference(c,far,15));
        rec.reference = [digest(short),digest(long)];
        const pair = [short,long].map(s => s.parts[0].x);
        if (gain===0) baseline = pair;
        else {
          rec.portChanges = pair.map((x,t) => ports.filter(i => x[i]!==baseline[t][i]).length);
          rec.privateChanges = pair.map((x,t) => x.filter((a,i) => !ports.includes(i) && a!==baseline[t][i]).length);
          if (gain===8) {
            assert.deepEqual(rec.portChanges,[0,0]);
            assert.ok(rec.privateChanges[0]>0);
          }
        }
        const p = S.compile(structuredClone(spec));
        const state = structuredClone(start);
        const native = p.native(state,near);
        inspect(rec,"native",native,short);
        assert.equal(native.work.route,"native");
        assert.deepEqual(state,start);
        const runner = p.feedback(state), cost = runner.cost();
        const proof = runner.proof();
        if (!cost.accepted) {
          rec.reason = cost.reason;
          assert.equal(proof,null);
          rec.status = "declined";
          continue;
        }
        rec.local = runner.info().local.map(({type,method,widths,period,ranks}) =>
          ({type,method,widths,period,ranks}));
        assert.ok(proof);
        assert.ok(runner.matches(state));
        const replay = p.verifyFeedback(state,structuredClone(proof));
        assert.ok(replay.matches(state));
        for (const [label,r] of [["built",runner],["verified",replay]]) {
          for (const [range,dt,expected] of [["Near",near,short],["Far",far,long]]) {
            const result = r.advance(state,dt);
            inspect(rec,label+range,result,expected);
            assert.equal(result.work.route,"feedback");
            assert.deepEqual(state,start);
          }
        }
        rec.status = "checked";
      } catch (error) {
        rec.error = String(error.message).slice(0,400);
      }
    }
  }
  const checked = ledger.filter(r => r.status==="checked");
  const failed = ledger.filter(r => r.status==="error").length;
  const declined = ledger.filter(r => r.status==="declined").length;
  const coordinates = checked.filter(r => r.local.some(l => l.type==="Coordinates")).length;
  console.log(encode({seed:seed.toLowerCase(),cases:ledger.length,failed,declined,checked:checked.length,
    coordinates,digest:hash(ledger),ledger}));
  if (failed) process.exitCode = 1;
}
