"use strict";
const assert=require("node:assert/strict");
const {prove}=require("../web/check.js");
const report={cold:0,mutations:0,rows:0,rowInputs:0,pairs:0,peerInputs:0,commuting:0,ordered:0,
  forcedFailures:0,replays:0,conePairs:0,independent:0,relationshipRejections:0};
const copy=x=>JSON.parse(JSON.stringify(x));
const indices=n=>Array.from({length:n},(_,i)=>i);
const machine=(delay,matrix=[])=>({kind:"machine",width:matrix.length,rows:[{next:0,delay,emit:true,matrix}]});
const action=(op,value,digit=0)=>({op,digit,value});
const wire=(from,to,action,every=1,phase=0)=>({from,to,action,event:"pulse",every,phase});
const delivery=(id,w)=>({type:"Deliver",id,target:w.to,action:copy(w.action),
  clock:{type:"Every",source:w.from,event:w.event,divisor:w.every,phase:w.phase}});
const accumulate=(id,w,ids)=>({type:"Accumulate",observation:"boundary",delivery:delivery(id,w),
  under:[{type:"CommutesWithSteps",node:w.to,wire:id},{type:"CommutesWithInputs",ids,wire:id}]});
const spec={
  nodes:[machine(2),machine(3,[[3,4,7],[2,5,3]]),
    {kind:"cell",config:{period:7,phase:2,lanes:[{period:8,phase:3,capacity:5}]}}],
  wires:[wire(0,1,action("add",8),3,1),wire(1,2,{op:"deliver",lane:0}),
    {from:2,event:"full",to:1,action:action("xor",8),every:1,phase:0}]
};
const claim={version:1,program:copy(spec),laws:[
  {type:"Affine",node:0,rows:[[0,2,true,[]]]},
  {type:"Affine",node:1,rows:[[0,3,true,[[3,4,7],[2,5,3]]]]},
  {type:"Sorter",node:2,clocks:[[7,2],[8,3]],capacities:[5]}],
  links:[accumulate(0,spec.wires[0],[2]),delivery(1,spec.wires[1]),delivery(2,spec.wires[2])]};
function cold(){
  const proposer=require.resolve("../web/propose.js");
  assert.equal(require.cache[proposer],undefined);
  const checked=prove(spec,claim);
  assert.deepEqual(checked,claim);
  assert.notEqual(checked,claim);
  assert.throws(()=>checked.program.nodes[1].rows[0].matrix[0][0]=4,TypeError);
  assert.throws(()=>checked.links[0].under[1].ids.pop(),TypeError);
  assert.deepEqual(prove(spec,{...claim,links:spec.wires.map((w,j)=>delivery(j,w))}).laws,claim.laws);
  const invalid=copy(claim);
  invalid.links[0].under[1].ids=[];
  assert.throws(()=>prove(spec,invalid),/invalid proof/);
  assert.equal(require.cache[proposer],undefined);
  report.cold++;
}
cold();
const M=require("../web/mosaic.js");
function replay(plan,s,dt,watch){
  const input=structuredClone(s),a=plan.advance(s,dt,watch),b=plan.direct(s,dt,watch);
  assert.deepEqual(s,input);
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.hit,b.hit);
  report.replays++;
  return a;
}
function mutations(){
  assert.deepEqual(M.propose(spec),claim);
  const imported=copy(claim),source=copy(spec);
  const plan=M.compile(source,{proof:imported});
  imported.links[0].type="Deliver";
  source.wires[0].phase=0;
  const exported=plan.proof();
  exported.links.splice(0,1);
  assert.deepEqual(plan.proof(),claim);
  replay(plan,plan.initial(),253n);
  for(const mutate of [
    p=>p.version++,p=>p.hidden=true,p=>p.program.nodes[0].rows[0].delay++,
    p=>p.program.wires.reverse(),p=>p.laws.pop(),p=>delete p.laws[1],
    p=>p.laws[0].type="Sorter",p=>p.laws[0].node++,p=>p.laws[0].rows[0][0]++,
    p=>p.laws[0].rows[0][1]++,p=>p.laws[0].rows[0][2]=false,
    p=>p.laws[1].rows[0][3][0][0]++,p=>p.laws[1].rows[0].push(0),
    p=>p.laws[2].capacities[0]++,p=>p.laws[2].clocks[1][1]++,
    p=>p.links.reverse(),p=>p.links.pop(),p=>delete p.links[0],
    p=>p.links[1].action.lane++,p=>p.links[1].target--,p=>p.links[1].id++,
    p=>p.links[0].observation="trace",p=>p.links[0].under.reverse(),
    p=>p.links[0].under[0].node--,p=>p.links[0].under[1].ids.pop(),
    p=>p.links[0].under[1].ids.push(1),p=>p.links[0].under[1].wire++,
    p=>p.links[0].delivery.clock.divisor++,p=>p.links[0].delivery.clock.phase++,
    p=>p.links[0].delivery.clock.source++,p=>p.links[0].delivery.clock.event="full",
    p=>p.links[0].delivery.action.value=0,p=>p.links[1]=accumulate(1,spec.wires[1],[]),
    p=>p.links[2]=accumulate(2,spec.wires[2],[0])
  ]){
    const p=copy(claim);
    mutate(p);
    assert.throws(()=>M.verify(spec,p));
    assert.throws(()=>M.compile(spec,{proof:p}));
    report.mutations++;
  }
}

function rows(){
  const cases=[
    ["add",8,[[3,4,7],[2,5,3]],true],
    ["add",8,[[3,4,7],[3,5,3]],false],
    ["add",8,[[4,4,7],[2,5,3]],false],
    ["xor",3,[[1,4,4],[0,5,3]],true],
    ["xor",3,[[1,2,4],[0,5,3]],false],
    ["xor",3,[[1,4,2],[0,5,3]],false],
    ["set",3,[[3,0,10],[0,5,3]],true],
    ["set",3,[[3,0,11],[0,5,3]],false],
    ["set",3,[[3,4,10],[0,5,3]],false],
    ["xor",8,[[5,3,10],[12,4,6]],true]
  ];
  for(const [op,value,matrix,expected] of cases){
    const update=([x,y])=>[op==="add"?(x+value)%16:op==="xor"?x^value:value,y];
    const step=([x,y])=>matrix.map(([a,b,c])=>(a*x+b*y+c)%16);
    let ok=true;
    for(const x of indices(16))for(const y of indices(16)){
      const l=step(update([x,y])),r=update(step([x,y]));
      if(l[0]!==r[0]||l[1]!==r[1])ok=false;
      report.rowInputs++;
    }
    assert.equal(ok,expected);
    const target=machine(3,[[1,0,0],[0,1,0]]);
    target.rows.push({next:0,delay:4,emit:false,matrix});
    const prog={nodes:[machine(2),target],wires:[wire(0,1,action(op,value))]};
    const proof=M.propose(prog);
    assert.equal(proof.links[0].type,ok?"Accumulate":"Deliver");
    const forced=copy(proof);
    forced.links[0]=accumulate(0,prog.wires[0],[]);
    if(ok)M.verify(prog,forced);
    else{
      assert.throws(()=>M.verify(prog,forced),/row interference/);
      report.forcedFailures++;
    }
    const plan=M.compile(prog,{proof});
    const start=plan.edit(plan.initial(),1,{op:"goto",value:1});
    start.parts[1].x=[11,13];
    replay(plan,start,53n);
    report.rows++;
  }
}

function pairs(){
  for(const a of indices(16))for(const b of indices(16)){
    let commutes=true;
    for(const x of indices(16)){
      if((((x+a)%16)^b)!==((x^b)+a)%16)commutes=false;
      report.peerInputs++;
    }
    const program={nodes:[machine(2),machine(3),machine(5,[[1,0]])],wires:[
      wire(0,2,action("add",a),2,1),wire(1,2,action("xor",b),3,2)]};
    const plan=M.compile(program),proof=plan.proof();
    assert.equal(plan.info().deferred,commutes?2:0);
    for(const j of [0,1]){
      const strong=accumulate(j,program.wires[j],[1-j]);
      assert.deepEqual(proof.links[j],commutes?strong:delivery(j,program.wires[j]));
      const forged=copy(proof);
      forged.links[j]=strong;
      if(commutes)M.verify(program,forged);
      else{
        assert.throws(()=>M.verify(program,forged),/wire interference/);
        report.forcedFailures++;
      }
    }
    const start=plan.edit(plan.initial(),2,action("set",(a*7+b)%16));
    const end=replay(plan,start,83n);
    let expected=start.parts[2].x[0];
    const counts=[0n,0n];
    for(let t=1;t<=83;t++){
      if(t%4===2){expected=(expected+a)%16;counts[0]++}
      if(t%9===3){expected^=b;counts[1]++}
    }
    assert.equal(end.state.parts[2].x[0],expected);
    assert.deepEqual(end.state.counts,counts);
    assert.equal(end.work.commuted,commutes?counts[0]+counts[1]:0n);
    const first=plan.advance(start,37n);
    assert.deepEqual(plan.advance(first.state,46n).state,end.state);
    replay(plan,first.state,46n,{node:0,event:"pulse"});
    report[commutes?"commuting":"ordered"]++;
    report.pairs++;
  }
}

function relationships(){
  const ids=indices(8),edges=[[0,1],[1,0],[1,2],[2,3],[1,4],[4,3],[5,6],[5,3],[7,3]];
  const graph={nodes:ids.map(i=>machine(i+2,[[1,i]])),wires:edges.map(([u,v])=>wire(u,v,action("add",1)))};
  const plan=M.compile(graph),r=plan.relations;
  const reachable=ids.map(i=>ids.map(j=>i===j));
  for(const [u,v] of edges)reachable[u][v]=true;
  for(const k of ids)for(const i of ids)for(const j of ids)if(reachable[i][k]&&reachable[k][j])reachable[i][j]=true;
  const ancestors=i=>ids.filter(k=>reachable[k][i]);
  const reject=fn=>{
    assert.throws(fn);
    report.relationshipRejections++;
  };
  for(const i of ids){
    assert.deepEqual(r.cone([i]),ancestors(i));
    for(const j of ids){
      if(ids.some(k=>reachable[k][i]&&reachable[k][j]))reject(()=>r.independent([i],[j]));
      else{
        const cert=r.independent([i],[j]);
        assert.deepEqual(cert.ancestors,[ancestors(i),ancestors(j)]);
        assert(r.unaffected(cert,i,j));
        report.independent++;
      }
      report.conePairs++;
    }
  }
  const left=r.independent([2],[6]),right=r.independent([4],[6]);
  const joint=r.tensor(right,left,left);
  assert.deepEqual(joint,{type:"Independent",left:[2,4],right:[6],ancestors:[[0,1,2,4],[5,6]],observation:"local histories"});
  assert.deepEqual(joint,r.independent([4,2,4],[6,6]));
  assert(r.unaffected(joint,2,6));
  assert(r.unaffected(joint,4,6));
  assert(!r.unaffected(joint,6,4));
  assert(!r.unaffected(joint,1,6));
  const fresh=r.verify(copy(joint));
  assert.notEqual(fresh,joint);
  assert(r.unaffected(fresh,4,6));
  const alien=M.compile(graph).relations.independent([4],[6]);
  const changed=copy(graph);
  changed.wires.push(wire(1,6,action("add",1)));
  for(const fn of [
    ()=>r.tensor(left),()=>r.tensor(left,r.independent([2],[7])),
    ()=>r.tensor(left,alien),()=>r.tensor(left,copy(right)),
    ()=>r.unaffected(copy(joint),2,6),()=>r.unaffected(alien,4,6),
    ()=>r.unaffected(joint,-1,6),()=>r.unaffected(joint,2,8),
    ()=>r.verify({...joint,left:[3]}),()=>r.verify({...joint,right:[5]}),
    ()=>r.verify({...joint,observation:"whole program"}),
    ()=>r.verify({...joint,ancestors:[[2,4],[6]]}),()=>r.verify({...joint,left:[4,2]}),
    ()=>M.compile(changed).relations.verify(copy(joint)),
    ()=>joint.ancestors[0].pop(),()=>joint.left.push(7),
    ()=>r.cone([]),()=>r.cone([8]),()=>r.cone([0.5]),()=>r.cone(Array(2))
  ])reject(fn);
  const h=plan.history();
  const baseline=h.local(6,147n);
  const f=h.fork(0n);
  f.edit(17n,2,action("set",11));
  f.edit(17n,4,{op:"goto",value:0});
  assert.deepEqual(f.local(6,147n),baseline);
  assert.deepEqual(f.at(147n).parts[6],baseline);
  assert.notDeepEqual(f.at(147n).parts[4],h.at(147n).parts[4]);
  assert.equal(f.info().ignoredEdits,2);
  assert.equal(f.info().reused,1);
}
mutations();
rows();
pairs();
relationships();
console.log(JSON.stringify(report));
