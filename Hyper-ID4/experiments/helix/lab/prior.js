const H=require("../../helix/web/helix.js");
const old=require("../evidence/race.json");
assert.equal(seed,old.seed);
const summary=[];
for(const g of cases()){
  const row=old.rows.find(r=>r.facts.id===g.id);
  if(!row.facts.long)continue;
  const p=H.compile(g.spec),s=p.initial(),t=BigInt(row.facts.long.dt);
  const expected=p.product(s).advance(s,t);
  assert.equal(hash(encode(expected.state)),row.facts.long.state);
  const anchor=p.anchor(s,t),a=anchor.info();
  const f=p.feedback(s),meta=f.info();
  assert(meta.accepted);
  const session=p.session();
  const methods=[anchor,f,session,session,session];
  const answers=methods.map(v=>v.advance(s,t));
  for(const x of answers){
    assert.deepEqual(x.state,expected.state);assert.equal(x.hit,null);
  }
  for(const d of [t-1n,t+11n,t*2n]){
    const ref=p.native(s,d);
    for(const r of [session,f,anchor]){
      const x=r.advance(s,d);
      assert.deepEqual(x.state,ref.state);assert.equal(x.hit,null);
    }
  }
  const z=structuredClone(s);
  z.parts[0].x[0]^=1;z.t+=1n<<160n;z.counts=z.counts.map(v=>v+53n);
  assert.deepEqual(session.advance(z,t).state,p.native(z,t).state);
  summary.push({id:g.id,dt:t,originalLead:a.originalLead,bound:a.bound,lead:a.lead,period:a.period,
    cuts:answers[0].work.cuts,transient:meta.transient,auto:answers.slice(2).map(r=>r.work.route)});
}
assert.equal(summary.length,old.rows.filter(r=>r.facts.long).length);
console.log(encode({seed,summary}));
