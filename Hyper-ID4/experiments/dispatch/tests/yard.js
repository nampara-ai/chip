"use strict";
const assert=require("node:assert/strict");
const Railway=require("../web/model.js");
const {compile}=require("../web/compiler.js");
const fs=require("node:fs");

function direct(visibility="quiet"){
  return {beat:0,visibility,q:[2,1,0,1,1,1,2,0],delay:[2,3,2,4,3,2,3,2],left:Array(8).fill(0),
    open:Array(8).fill(true),next:[1,2,3,0,5,6,7,4],sent:Array(8).fill(0),
    flags:Array(8).fill(0),regs:Array(8).fill(16),events:0,signals:0};
}
function vector(d){
  return d.q.map((n,i)=>({pc:d.beat*32%256,regs:d.regs[i],flags:d.flags[i],
    ram:[n,d.left[i],d.delay[i]-1,Number(d.open[i]),...Array(12).fill(0)]}));
}
function tick(d,beats,notify){
  const arrivals=new Uint8Array(8);
  d.events=d.signals=0;
  for(let k=0;k<beats;k++){
    let observed=0,transfers=0;
    arrivals.fill(0);
    for(let i=0;i<8;i++){
      const old=d.q[i];
      const send=d.open[i]&&old>0&&!d.left[i];
      if(send){
        d.q[i]--;
        arrivals[d.next[i]]++;
        d.sent[i]++;
        d.left[i]=d.delay[i]-1;
        transfers++;
        if(d.visibility==="all"||(d.visibility==="switches"&&(i===1||i===5)))observed|=1<<i;
      }else d.left[i]=Math.max(0,d.left[i]-1);
      d.regs[i]=16+(send?256:0)+d.q[i];
      d.flags[i]=2+Number(!d.q[i])+4*Number(d.q[i]>=8)+8*Number(send&&old===8);
    }
    for(let i=0;i<8;i++)d.q[i]+=arrivals[i];
    if(observed){
      d.events++;
      for(let h=observed;h;h&=h-1)d.signals++;
    }
    if(notify)notify(d,observed,transfers);
    d.beat++;
  }
}
function check(sim,d,metrics=true){
  const r=sim.read();
  assert.equal(r.beat,d.beat);
  assert.deepEqual(sim.states,vector(d));
  assert.equal(r.visibility,d.visibility);
  assert.deepEqual(r.stations,d.q.map((queue,i)=>({queue,open:d.open[i],dwell:d.delay[i],
    next:d.next[i],sent:d.sent[i],remaining:d.left[i]})));
  if(metrics){
    assert.equal(r.work.events,d.events);
    assert.equal(r.work.signals,d.signals);
    assert.ok(r.work.steps+r.work.folded>=r.work.clocks*8);
    if(!r.work.replays)assert.equal(r.work.steps+r.work.folded,r.work.clocks*8);
  }
}
function random(seed){
  return n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)};
}
function mutate(sim,d,rng){
  const i=rng(8),which=rng(6);
  if(which===0){
    const j=rng(2)?1:5;
    d.next[j]=d.next[j]===6?2:6;
    sim.edit(j,{next:d.next[j]});
  }else if(which===1){
    d.open[i]=!d.open[i];sim.edit(i,{open:d.open[i]});
  }else if(which===2){
    d.visibility=["quiet","all","switches"][rng(3)];
    sim.observe(d.visibility);
  }else if(which===3){
    d.delay[i]=1+rng(12);d.left[i]=Math.min(d.left[i],d.delay[i]-1);
    sim.edit(i,{dwell:d.delay[i]});
  }else{
    const n=d.q.reduce((a,b)=>a+b);
    if(d.q[i]&&(which===4||n===15)){sim.edit(i,{delta:-1});d.q[i]--}
    else if(n<15){sim.edit(i,{delta:1});d.q[i]++}
  }
}
function exercise(){
  const rng=random(113299);
  let checks=0,edits=0,steps=0,corrupt=0,seeks=0,imports=0;
  for(const policy of ["auto","dense","sparse"])for(let trial=0;trial<12;trial++){
    const sim=new Railway(policy);
    let d=direct();
    const history=[];
    for(let j=0;j<48;j++){
      if(j%3!==0){mutate(sim,d,rng);edits++}
      history.push(structuredClone(d));
      const beats=1+rng(28);
      sim.advance(beats);tick(d,beats);
      check(sim,d);checks++;steps+=beats;
    }
    const end=sim.read().beat;
    for(let j=0;j<10;j++){
      const want=history[rng(history.length)];
      sim.seek(want.beat);check(sim,want,false);seeks++;
      if(j%5===0){
        const restored=new Railway(policy);
        restored.load(sim.dump());imports++;check(restored,want,false);
        restored.advance(end-want.beat);
        check(restored,d,false);
      }
    }
    const branch=history[8];
    sim.seek(branch.beat);sim.edit(1,{dwell:7});
    assert.equal(sim.read().end,branch.beat);
    assert.throws(()=>sim.seek(end));
    branch.delay[1]=7;branch.left[1]=Math.min(6,branch.left[1]);
    tick(branch,100);sim.advance(100);check(sim,branch);checks++;
    const saved=sim.dump();
    for(const wrong of ["",saved.slice(0,-2),saved.replace("Basin","Cove"),'{"data":[1]}']){
      assert.throws(()=>sim.load(wrong));assert.equal(sim.dump(),saved);corrupt++;
    }
  }
  const sim=new Railway();
  const start=sim.advance(4000);
  const again=sim.advance(4000);
  sim.seek(4000);assert.deepEqual(sim.read().stations,start.stations);
  sim.advance(4000);assert.deepEqual(sim.read().stations,again.stations);
  const held=new Railway();
  for(let i=0;i<8;i++)held.edit(i,{open:false});
  const quiet=held.advance(100000);
  assert.equal(quiet.stations.reduce((n,x)=>n+x.sent,0),0);
  assert.equal(quiet.work.groups,8);assert.ok(quiet.work.folded);
  for(let i=0;i<7;i++)held.edit(0,{delta:1});
  const full=held.dump();
  for(const bad of [{delta:1},{dwell:13},{open:1},{next:6},{delta:0}]){
    assert.throws(()=>held.edit(0,bad));assert.equal(held.dump(),full);
  }
  assert.throws(()=>held.edit(2,{delta:-1}));
  const all=held.read();
  const loaded=new Railway();
  loaded.load(full);assert.deepEqual(loaded.read().stations,all.stations);
  const backlog=new Railway();
  for(let i=0;i<100;i++)backlog.advance(100000);
  assert.throws(()=>backlog.advance(1));
  const recovered=new Railway();
  recovered.load(backlog.dump());
  assert.deepEqual(recovered.states,backlog.states);
  assert.deepEqual(recovered.sent,backlog.sent);
  console.log(JSON.stringify({checks,edits,steps,seeks,imports,corrupt,maxBeat:recovered.beat,
    maxBeatTransfers:recovered.sent.reduce((s,v)=>s+v)},null,2));
}
function line(s){
  return [s.pc,s.regs,s.flags,s.ram.reduce((v,x,i)=>v+(BigInt(x)<<BigInt(4*i)),0n)].join(" ");
}
function makeFixture(){
  const rng=random(892431),sim=new Railway(),d=direct();
  const code=Railway.board(d.next,d.open,d.visibility).devices[0].rom;
  let rows=[code.join(" ")];
  for(let j=0;j<104;j++){
    if(j===1||j===2){d.visibility=j===1?"switches":"all";sim.observe(d.visibility)}
    if(j>=3)mutate(sim,d,rng);
    const count=j===0?100000:j<3?1000:1+rng(85);
    const exposure=d.q.map((_,i)=>Number(d.visibility==="all"||(d.visibility==="switches"&&[1,5].includes(i))));
    rows.push([count,...exposure,...d.next].join(" "),...vector(d).map(line));
    const board=Railway.board(d.next,d.open,d.visibility);
    const runs=["dense","sparse","auto"].map(policy=>({
      plan:compile(board.devices,board.wires,policy),states:vector(d)
    }));
    let prev=d.sent.slice();
    function compare(dt,mask,expected){
      const signals=expected.map((_,i)=>BigInt((mask>>i)&1));
      const routes=board.wires.map(w=>d.sent[w.source]-prev[w.source]);
      for(const run of runs){
        const q=run.plan.run(run.states,count*27-last);
        assert.equal(q.elapsed,dt);
        assert.deepEqual(q.states,expected);
        assert.deepEqual(q.hits,signals);
        assert.deepEqual(q.counts,routes);
        run.states=q.states;
      }
      prev=d.sent.slice();
    }
    let pending=0,last=0;
    const start=d.beat;
    tick(d,count,(a,bits,transfers)=>{
      pending+=transfers;
      if(!bits)return;
      const when=(a.beat-start)*27+19;
      const expected=vector(a).map(s=>({...s,pc:(s.pc+24)&255}));
      compare(when-last,bits,expected);
      rows.push([when-last,pending,bits].join(" "),...expected.map(line));
      last=when;pending=0;
    });
    compare(count*27-last,0,vector(d));
    rows.push([count*27-last,pending,0].join(" "),...vector(d).map(line));
    sim.advance(count);check(sim,d);
  }
  return rows.join("\n")+"\n";
}
if(require.main===module){
  if(process.argv[2]==="fixtures")fs.writeFileSync(process.argv[3],makeFixture());
  else exercise();
}
module.exports={check,tick,direct,vector,mutate,random,compile};
