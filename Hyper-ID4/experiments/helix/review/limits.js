function localCheck(spec,start,begin,end,perTarget){
  const s=structuredClone(start),sim=simulator(spec);
  for(let i=0;i<begin.t;i++)sim.tick(s);
  const span=end.t-begin.t,orders=perTarget.map(k=>span*k);
  const ops=spec.nodes.map(()=>[]);
  for(let t=1;t<=2*Math.max(...orders);t++){
    const due=s.parts.map((p,i)=>p.age+1===spec.nodes[i].rows[p.q].delay?p.q:-1);
    const before=s.counts.slice();
    sim.tick(s);
    const deliveries=spec.nodes.map(()=>[]);
    spec.wires.forEach((w,j)=>{if(before[j]!==s.counts[j])deliveries[w.to].push(j)});
    orders.forEach((period,i)=>{
      if(t>2*period||due[i]<0&&!deliveries[i].length)return;
      ops[i].push([t,due[i],deliveries[i]]);
    });
  }
  return ops.map((events,i)=>{
    const d=orders[i],first=events.filter(e=>e[0]<=d);
    assert.deepStrictEqual(events.slice(first.length),first.map(([t,q,ports])=>[t+d,q,ports]));
    return first.length;
  });
}
function examine({spec,start}){
  const control=spec.wires.filter(w=>w.action.op==="goto"),sim=simulator(spec),s=structuredClone(start);
  const signature=(wires)=>encode([s.parts.map(v=>[v.q,v.age]),wires.map(w=>Number(s.parts[w.from].pulses%BigInt(w.every)))]);
  const seen=new Map(),complete=new Map();
  const point=cuts=>({cuts,t:Number(s.t-start.t),pulses:s.parts.map((v,i)=>Number(v.pulses-start.parts[i].pulses))});
  const gcd=(x,y)=>y?gcd(y,x%y):x;
  const lcm=(x,y)=>x/gcd(x,y)*y;
  let cuts=0;
  for(let t=0;t<=1000000;t++){
    if(t){
      sim.tick(s);
      if(s.parts.every(v=>v.age!==0))continue;
      cuts++;
    }
    const key=signature(control);
    const fullKey=signature(spec.wires);
    if(!seen.has(key)){
      assert(!complete.has(fullKey));
      complete.set(fullKey,cuts);
      seen.set(key,point(cuts));
      continue;
    }
    const begin=seen.get(key),end=point(cuts);
    const scale=spec.wires.map(w=>w.every/gcd(w.every,end.pulses[w.from]-begin.pulses[w.from]));
    const order=scale.reduce(lcm,1);
    const full={cuts:begin.cuts+order*(end.cuts-begin.cuts),t:begin.t+order*(end.t-begin.t)};
    assert(Number.isSafeInteger(full.t)&&full.t<=2000000);
    const perTarget=spec.nodes.map((_,j)=>scale.reduce((n,k,i)=>spec.wires[i].to===j?lcm(n,k):n,1));
    const localEnd=begin.cuts+Math.max(...perTarget)*(end.cuts-begin.cuts);
    if(order===1)assert.equal(complete.get(fullKey),begin.cuts);
    else{
      assert(!complete.has(fullKey));
      complete.set(fullKey,end.cuts);
    }
    let confirmed=0;
    for(let step=1;step<order;step++){
      for(let delta=begin.t;delta<end.t;delta++){
        sim.tick(s);
        if(s.parts.every(v=>v.age!==0))continue;
        confirmed++;
        const k=signature(spec.wires);
        if(confirmed+end.cuts===full.cuts)assert.equal(complete.get(k),begin.cuts);
        else{
          assert(!complete.has(k));
          complete.set(k,end.cuts+confirmed);
        }
      }
    }
    assert.equal(confirmed+end.cuts,full.cuts);
    assert.equal(Number(s.t-start.t),full.t);
    const localBatches=localCheck(spec,start,begin,end,perTarget);
    return {perTarget,localEnd,localBatches,nodes:spec.nodes.length,ports:spec.wires.length,control:control.length,begin,end,order,scale,full};
  }
  throw Error("diagnostic limit");
}
const data=require("../evidence/campaign.json");
const rows=data.rows.filter(r=>r.kind==="mesh").map(r=>{
  const c=make(data.seed,r.index);
  assert.equal(hash(c),r.input);
  return {index:r.index,accepted:r.accepted,reason:r.reason,...examine(c)};
});
console.log(encode(rows));
