const original=require("../evidence/race.json");
const raw=["native","lattice","axis","law"];
const scales=[1,4,16,64];
const avg=x=>Math.exp(x.reduce((a,b)=>a+Math.log(b),0)/x.length);
const rows=[];
for(let id=0;id<draws;id++){
  const {spec,edits}=draw("hidden",id),key=hash(spec);
  assert.equal(key,original.rows[8+id].facts.program);
  const jobs=edits.slice(0,6).map((t,j)=>({s:change(spec,j),t}));
  assert.equal(new Set(jobs.map(({s})=>s.parts[0].x.join(","))).size,6);
  for(const scale of rotate(scales,id)){
    const ns=Object.fromEntries(raw.map(k=>[k,[]])),routes={},baseline=[];
    for(let r=-1;r<4;r++)for(const name of rotate(raw,id+r+1)){
      const input=jobs.map(({s,t})=>[structuredClone(s),BigInt(t*scale)]);
      const then=now();
      const plan=(name==="lattice"?L:A).compile(spec);
      const engine=name==="native"?{advance:plan.native}:name==="law"?plan.feedback(input[0][0]):plan.session({uses:input.length,reuse:false});
      const answers=input.map(([s,t])=>engine.advance(s,t));
      const dt=Number(now()-then);
      assert(Number.isSafeInteger(dt)&&dt>0);
      if(r>=0)ns[name].push(dt);
      const trace=answers.map(y=>y.work.route).join(",");
      if(routes[name])assert.equal(trace,routes[name]);
      routes[name]=trace;
      const data=[];
      for(const [j,{state,hit,work}] of answers.entries()){
        const [s,t]=input[j];
        assert.deepEqual(s,jobs[j].s);
        assert.equal(hit,null);
        assert(!["prefix","cached"].includes(work.route));
        assert.equal(state.t,s.t+t);
        if(name==="law")assert.equal(work.route,"feedback");
        if(name==="native"){
          assert.equal(work.route,"native");
          assert.equal(work.skipped,0n);
          assert.equal(work.cuts,Math.floor(Number(t)/spec.nodes[0].rows[0].delay));
        }
        data.push(state);
      }
      if(!baseline.length)baseline.push(...data);
      else assert.deepEqual(data,baseline);
    }
    rows.push({id,key,scale,ns,routes,digest:hash(baseline)});
  }
}
const ratios=scales.map(scale=>{
  const group=rows.filter(row=>row.scale===scale);
  const us=Object.fromEntries(raw.map(k=>[k,avg(group.map(row=>{
    const v=row.ns[k].slice().sort((a,b)=>a-b);
    return (v[1]+v[2])/2000;
  }))]));
  return {scale,us,relative:us.lattice/us.axis,direct:us.native/us.law,selected:group.map(r=>r.routes.axis)};
});
console.log(encode({seed,host,rows,ratios}));
