const campaign=require("../evidence/campaign.json");
const limits=require("../evidence/limits.json");
const report=[];
function oldMesh(c,periods,p,law){
  const {spec,start,wide}=c,sim=simulator(spec);
  const lead=periods.begin.t,span=periods.full.t-lead;
  const source=sim.run(start,BigInt(lead)).state;
  const residue=BigInt(span),n=(wide-BigInt(lead))/residue,tail=(wide-BigInt(lead))%residue;
  const first=sim.run(source,residue).state;
  const second=sim.run(first,residue).state;
  for(const [i,a] of source.parts.entries()){
    assert.deepEqual([first.parts[i].q,first.parts[i].age],[a.q,a.age]);
    for(const k of ["pulses","rounds"])assert.equal(second.parts[i][k]-first.parts[i][k],first.parts[i][k]-a[k]);
  }
  spec.wires.forEach(({from,every},i)=>{
    assert.equal((first.parts[from].pulses-source.parts[from].pulses)%BigInt(every),0n);
    assert.equal(second.counts[i]-first.counts[i],first.counts[i]-source.counts[i]);
  });
  const state=structuredClone(source);
  state.t+=n*residue;
  for(let i=0;i<state.counts.length;i++)state.counts[i]+=n*(first.counts[i]-source.counts[i]);
  const history=state.parts.map(()=>({points:[],seen:new Map()}));
  let z=source;
  while(!history.every(a=>a.period)){
    for(const [i,h] of history.entries()){
      if(h.period)continue;
      const x=z.parts[i].x,key=x.join(",");
      if(h.seen.has(key)){
        h.head=h.seen.get(key);
        h.period=h.points.length-h.head;
        continue;
      }
      h.seen.set(key,h.points.length);
      h.points.push(x);
      assert(h.points.length<=128,"literal mesh control budget");
    }
    if(!history.every(a=>a.period))z=sim.run(z,residue).state;
  }
  for(const [i,a] of state.parts.entries()){
    const h=history[i];
    for(const k of ["pulses","rounds"])a[k]+=n*(first.parts[i][k]-source.parts[i][k]);
    a.x=h.points[h.head+Number((n-BigInt(h.head))%BigInt(h.period))];
  }
  const exact=sim.run(state,tail);
  accounting(spec,start,wide,null,exact);
  for(const r of [law,p,p.verifyFeedback(start,law.proof())]){
    const answer=r.advance(start,wide);
    assert.equal(answer.work.route,"feedback");
    assert.deepEqual(answer.state,exact.state);
    assert.equal(answer.hit,null);
  }
  for(const t of [lead-1,lead,lead+1,lead+span-1,lead+span,lead+span+1]){
    const dt=BigInt(t);
    assert.deepEqual(law.advance(start,dt).state,sim.run(start,dt).state);
  }
  return {lead,span,head:history.map(h=>h.head),period:history.map(h=>h.period),wideBits:wide.toString(2).length,digest:hash(exact.state)};
}
for(const original of campaign.rows){
  const c=make(campaign.seed,original.index);
  assert.equal(hash(c),original.input);
  const row={index:original.index,queries:0,comparisons:0,hits:0,misses:0,refusals:0,wide:0,reference:0};
  exercise(c,row);
  assert.equal(row.answers,original.answers);
  assert(row.accepted);
  if(!original.accepted){
    const p=H.compile(c.spec),law=p.feedback(c.start),data=law.info();
    const control=limits.find(r=>r.index===row.index);
    row.recovered=oldMesh(c,control,p,law);
    row.work={steps:data.steps,tape:data.tape,lifts:data.lifts,local:data.local};
  }
  delete row.returns;
  report.push(row);
}
console.log(encode({graphs:report.length,comparisons:report.reduce((n,r)=>n+r.comparisons,0),report}));
