"use strict";
const assert=require("node:assert/strict");
const {isDeepStrictEqual:equal}=require("node:util");
const {board,orbit,tied}=require("./fixture.js");
const dense=require("../../dispatch/web/compiler.js");
const {example}=require("../../context/train/fit.js");
const tallies=()=>({replies:0,shared:0,joins:0,restores:0,bits:0,matches:0,misses:0,
  tied:0,huge:0,guards:0,ticks:0,orbits:0,wideWindows:0});
const big=10n**120n;
const totals=r=>({clocks:r.elapsed,rounds:r.rounds,counts:r.counts});
const index=(api,b,share=true)=>api.compile(b.devices,b.wires,"confluence",{share});
function check(stats,p,q,e){
  const {states,elapsed,counts,hits,work:w}=q;
  const {rounds,partial}=w;
  assert.deepEqual({states,elapsed,counts,hits,rounds,partial},e);
  assert.equal(w.mode,"confluence");
  assert.equal(w.method,w.mode);
  assert.equal(w.steps+w.folded,elapsed);
  assert(w.probes<=17&&w.comparisons<=13&&w.steps<=256);
  assert(w.built>=0&&w.built<=w.intervals&&w.intervals<=4096);
  assert(w.intervals<=w.retained&&w.retained<=8192);
  assert([w.joined,w.restored,w.shared].every(x=>typeof x==="boolean"));
  if(w.joined||w.shared)assert(p.info().join);
  if(hits[0]){
    assert.equal(hits[0],tied);
    assert.equal(BigInt(counts.at(-1)),1n);
    stats.tied++;
  }
  if(elapsed>=big)stats.huge++;
  stats.replies++;
  stats.shared+=Number(w.shared);
  stats.joins+=Number(w.joined);
  stats.restores+=Number(w.restored);
  return w;
}
function subject(stats,b,p,s){
  const o=orbit(b,s);
  stats.orbits++;
  stats.ticks+=Number(o.end.elapsed);
  const ask=(k,n)=>{
    const before=structuredClone(s),q=p[k]([s],n);
    assert.deepEqual(s,before);
    const w=check(stats,p,q,o.answer(k,n));
    const a=p.info().join;
    if(a){
      const z=k.startsWith("measure")?a.source.rounds:a.source.clocks;
      assert.equal(w.shared,BigInt(n)>z);
    }
    return w;
  };
  function sweep(){
    for(let i=Number(o.end.elapsed)+1;i>=0;i--)ask("run",i);
    for(let i=0;i<=o.returns.length;i++)ask("measure",i);
    for(const k of ["runBig","measureBig"])ask(k,big+17n);
    if(o.first){
      for(const [k,key] of [["runBig","elapsed"],["measureBig","rounds"]]){
        const width=o.end[key]-o.first[key],t=o.first[key]+big*width;
        for(const delta of [-1n,0n,1n,width-1n,width,width+1n]){
          ask(k,t+delta);
          stats.wideWindows++;
        }
      }
    }
    const cycle=p.info().cycle;
    if(cycle){
      const a=o.answer("measureBig",cycle.start),z=o.answer("measureBig",cycle.start+cycle.rounds);
      assert.deepEqual(a.states,z.states);
      assert.equal(z.elapsed-a.elapsed,cycle.clocks);
      const laps=big+11n;
      for(const [k,t,d] of [["runBig",a.elapsed,cycle.clocks],["measureBig",cycle.start,cycle.rounds]]){
        for(const delta of [-1n,0n,1n]){
          assert.equal(ask(k,t+laps*d+delta).skips,(laps*d+delta)/d);
        }
      }
    }
  }
  return {ask,sweep,o};
}
function branches(api,stats){
  const result=[];
  for(const opt of [{},{phase:true},{phase:true,publish:0xc1},{phase:true,publish:0xf4}]){
    const b=board(opt),p=index(api,b),a=subject(stats,b,p,b.seed()),z=subject(stats,b,p,b.seed(0));
    const donor=a.ask("runBig",big);
    assert(!donor.joined&&!donor.shared);
    const before=p.info().intervals;
    const x=a.o.returns[1],y=z.o.returns[4];
    assert.deepEqual(x.states,y.states);
    assert.notEqual(x.elapsed,y.elapsed);
    assert.notDeepEqual(x.counts,y.counts);
    assert(x.counts[2]>y.counts[2]&&x.counts[0]<y.counts[0]);
    const near=z.ask("run",1);
    assert(near.joined&&!near.shared&&near.built===1);
    const join={source:totals(y),donor:totals(x),state:y.states[0]};
    assert.deepEqual(p.info().join,join);
    assert.equal(p.info().retained,before+1);
    assert.equal(z.ask("runBig",y.elapsed).shared,false);
    assert.equal(z.ask("measureBig",y.rounds+1n).shared,true);
    z.sweep();
    const changes=p.info().join;
    changes.state.ram.fill(0);
    changes.donor.counts.fill(999n);
    changes.source.counts.fill(999n);
    const copy=p.runBig([b.seed(0)],y.elapsed);
    copy.states[0].ram.fill(3);
    copy.counts.fill(999n);
    assert.deepEqual(p.info().join,join);
    z.ask("runBig",y.elapsed);
    assert(a.ask("measureBig",big).restored);
    a.sweep();
    const back=z.ask("measureBig",big);
    assert(back.restored&&!back.joined&&back.shared&&back.built===0);
    if(opt.publish){
      assert.equal(z.o.end.hits[0],tied);
      assert.equal(z.o.end.partial===0n,opt.publish===0xf4);
      for(const n of [-1n,0n,1n])z.ask("runBig",z.o.end.elapsed+n);
    }
    const separate=index(api,b,false);
    subject(stats,b,separate,b.seed()).ask("runBig",big);
    const full=subject(stats,b,separate,b.seed(0)).ask("runBig",big);
    assert(!full.joined&&!full.shared&&full.built>1);
    assert.equal(separate.info().join,null);
    result.push({phase:!!opt.phase,opcode:opt.publish||0,tail:p.info().tail,
      saved:full.built-near.built,source:join.source,donor:join.donor});
  }
  return result;
}
function anchors(api,stats){
  for(const cfg of [{},{publish:0xc1},{phase:true},{keep:true,escape:true}]){
    const b=board(cfg),p=index(api,b),s=b.seed(cfg.keep?0:14),r=subject(stats,b,p,s);
    r.ask("measureBig",big);
    const e=r.o.returns.filter(x=>x.counts[1]===(cfg.phase?16n:3n)&&x.partial===0n)[0]||r.o.returns[1];
    const t=subject(stats,b,p,e.states[0]);
    const w=t.ask("runBig",big);
    assert.equal(w.built,0);
    assert(w.joined&&w.shared);
    const j=p.info().join;
    assert.deepEqual(j.donor,totals(e));
    assert.deepEqual(j.source,totals(t.o.returns[0]));
    assert.deepEqual(j.state,e.states[0]);
    t.sweep();
    if(cfg.escape)assert.equal(p.info().tail,"independent");
  }
}
function distinctions(api,stats){
  for(const cfg of [{keep:true},{keep:true,erase:true},{keep:true,phase:true}]){
    const b=board(cfg),p=index(api,b),s=b.seed(0,cfg.erase?2:0),v=structuredClone(s);
    if(cfg.erase)v.ram[1]^=1;
    else v.flags^=cfg.phase?2:8;
    const a=subject(stats,b,p,s),d=subject(stats,b,p,v);
    a.ask("runBig",big);
    const u=a.o.returns[1].states[0],z=d.o.returns[1].states[0];
    assert.deepEqual(u.ram,z.ram);
    assert.equal(u.pc,z.pc);
    assert.equal(cfg.erase?u.flags:u.regs,cfg.erase?z.flags:z.regs);
    assert.notEqual(cfg.erase?u.regs:u.flags,cfg.erase?z.regs:z.flags);
    assert(!d.ask("measure",1).joined);
    const w=d.ask("measureBig",big);
    assert.equal(w.joined,!!cfg.erase);
    if(cfg.erase)assert.equal(p.info().join.source.rounds,2n);
    if(cfg.phase){
      const a=d.o.returns[1].states[0],z=d.o.returns[3].states[0];
      assert.notEqual(a.pc,z.pc);
      assert.deepEqual({...a,pc:z.pc},z);
      assert.equal(p.info().cycle.rounds,16n);
    }
    d.sweep();
  }
}
function admission(api,stats){
  const b=board(),p=index(api,b),session=(u,v)=>subject(stats,b,p,b.seed(u,v));
  const a=session(14,0),z=session(0,0),c=session(15,2);
  assert.equal(a.ask("run",1).tail,null);
  assert(!z.ask("measureBig",big).joined);
  const recovered=a.ask("measureBig",big);
  assert(recovered.joined&&recovered.restored&&recovered.built===0);
  const j=c.ask("runBig",big);
  assert(j.joined&&!j.restored&&j.built===1);
  assert.deepEqual(p.info().join.donor,totals(z.o.returns.find(x=>x.counts[1]===3n)));
  assert.equal(p.info().roots,2);
  assert(!a.ask("runBig",big).restored);
  assert(z.ask("runBig",big).restored);
  assert(!c.ask("runBig",big).restored);
  const disjoint=index(api,b);
  const paths=[0,1,2].map(v=>{
    const s=b.seed();
    s.ram[15]=v;
    return subject(stats,b,disjoint,s);
  });
  for(const [k,restore] of [[0,false],[1,false],[0,true],[2,false],[0,true],[1,false]]){
    const w=paths[k].ask("measureBig",big);
    assert.equal(w.restored,restore);
    assert(!w.shared&&!w.joined);
    assert.equal(w.built===0,restore);
  }
  const two=index(api,b);
  const profiles=[0,1,2].map(v=>{
    const s=b.seed();
    s.regs|=v<<12;
    return subject(stats,b,two,s);
  });
  for(const [k,restore] of [[0,false],[1,false],[0,true],[2,false],[1,true],[0,false]]){
    const w=profiles[k].ask("runBig",big);
    assert.equal(w.restored,restore);
    assert.equal(w.built===0,restore);
    assert(two.info().live<=2*w.intervals);
  }
}
function limits(api,stats){
  const b=example(6,5,3),p=index(api,b),scalar=dense.compile(b.devices,b.wires,"dense");
  const deny=(f,what)=>{
    assert.throws(f,what);
    stats.guards++;
  };
  const x=b.start,y=structuredClone(x);
  y.ram[15]^=1;
  deny(()=>p.runBig([x],big),e=>e instanceof api.Refusal&&e.message==="interaction index budget");
  assert.equal(p.info().retained,4096);
  for(const s of [x,y,x])for(const n of [0,1,123,8192]){
    const {states,elapsed,counts,hits,work:w}=p.run([s],n);
    const r=scalar.run([s],n);
    assert.deepEqual({states,elapsed,counts,hits},{states:r.states,elapsed:r.elapsed,counts:r.counts,hits:r.hits});
    assert(!w.joined&&!w.shared);
  }
  deny(()=>p.measureBig([x],big),e=>e instanceof api.Refusal&&e.message==="interaction index budget");
  deny(()=>index(api,b,0),TypeError);
  deny(()=>p.runBig([x],123),RangeError);
  deny(()=>p.measure([x],2**40+1),RangeError);
  deny(()=>p.measureBig([x],-1n),RangeError);
  deny(()=>p.run([x],NaN),RangeError);
  deny(()=>p.run([{...x,flags:16}],0),RangeError);
  deny(()=>p.run([{...x,ram:Array(16)}],0),TypeError);
}
function bitTest(api,j,stats){
  const page=Array(32).fill(0);
  page.splice(16,6,0xb0,0x31,0xc0,0xb1,0x52,0xc1);
  const devices=[{rom:Array(8).fill(page).flat(),watches:[{op:[255,0xc1]}],publish:0n}];
  const wires=[{source:0,target:0,digit:0,mode:"set",field:"ram",index:1,scale:0,bias:0,trigger:1n}];
  const s={pc:0,flags:0,regs:0xd9fd,ram:[0,0,0,0,0,0,8,13,0,0,0,12,0,0,0,0]},z=structuredClone(s);
  if(j<8)z.pc^=1<<j;
  else if(j<24)z.regs^=1<<(j-8);
  else if(j<28)z.flags^=1<<(j-24);
  else z.ram[(j-28)>>2]^=1<<(j%4);
  const p=index(api,{devices,wires}),r=dense.compile(devices,wires,"dense");
  const extent=321;
  function expected(a,n){
    const {states,elapsed,counts,hits}=r.run([a],n);
    return {states,elapsed,counts,hits,rounds:Math.floor(n/32),partial:n%32};
  }
  function one(a,n){
    const t=expected(a,n),q=p.run([a],n);
    for(const k of ["states","elapsed","counts","hits"])if(!equal(q[k],t[k]))return k;
    if(stats)check(stats,p,q,t);
    return q.work;
  }
  const first=one(s,extent);
  if(typeof first==="string")return first;
  const initial=one(z,0);
  if(typeof initial==="string")return initial;
  const next=one(z,extent);
  if(typeof next==="string")return next;
  if(stats){
    let expectedJoin=null;
    if(s.pc===z.pc&&(s.regs>>4)===(z.regs>>4)){
      const candidates=[];
      for(let k=0;k<=9;k++)candidates.push(expected(s,32*k));
      for(let k=0;k<=9;k++){
        const src=expected(z,32*k);
        const match=candidates.find(t=>equal(src.states,t.states));
        if(match){
          expectedJoin={source:totals(src),donor:totals(match),state:src.states[0]};
          break;
        }
      }
    }
    assert.equal(next.joined,!!expectedJoin);
    assert.equal(next.shared,!!expectedJoin);
    if(expectedJoin){
      const join=p.info().join;
      for(const k of ["source","donor"]){
        const v=expectedJoin[k];
        v.counts=v.counts.map(BigInt);v.rounds=BigInt(v.rounds);v.clocks=BigInt(v.clocks);
      }
      assert.deepEqual(join,expectedJoin);stats.matches++;
    }else stats.misses++;
    for(const n of [1,17,22,31,32,33,64,255,256,257])assert.equal(typeof one(z,n),"object");
    stats.bits++;
  }
  const last=one(s,extent);
  if(typeof last==="string")return last;
  return last.restored?"pass":"restored";
}
function rotate(api,stats){
  const devices=[{rom:Array(64).fill([0xb0,0xc0,0xb1,0xc1]).flat(),watches:[{op:[255,0xc1]}],publish:0n}];
  const wires=[{source:0,target:0,digit:0,mode:"set",field:"ram",index:1,scale:0,bias:0,trigger:1n}];
  const s={pc:0,flags:1,regs:0,ram:Array(16).fill(0)},p=index(api,{devices,wires});
  for(let n=0;n<=256;n++){
    const q=p.run([s],n);
    if(q.states[0].pc!==n%256)return "states";
    const rounds=Math.floor(n/4);
    if(stats)check(stats,p,q,{states:[{...s,pc:n%256}],elapsed:n,counts:[rounds],hits:[0n],rounds,partial:n%4});
  }
  return "pass";
}
function eviction(api){
  const b=board(),p=index(api,b),q=index(api,b);
  const run=(plan,s)=>plan.run([s],1024).work;
  const s=b.seed(),t=b.seed(0),u=b.seed(15,2);
  run(p,s);
  assert(run(p,t).joined);
  const w=run(p,u);
  if(!w.joined||w.built!==1)return "pin";
  const roots=[0,1,2].map(i=>{const a=b.seed();a.ram[15]=i;return a});
  for(const k of [0,1,0,2])run(q,roots[k]);
  if(!run(q,roots[0]).restored)return "lru";
  const partial=index(api,b);
  partial.run([s],1);
  if(partial.measure([t],4).work.joined)return "open";
  return "pass";
}
function run(api){
  const counts=tallies();
  const offsets=branches(api,counts);
  anchors(api,counts);
  distinctions(api,counts);
  admission(api,counts);
  limits(api,counts);
  for(let j=0;j<92;j++)assert.equal(bitTest(api,j,counts),"pass");
  assert.equal(rotate(api,counts),"pass");
  assert.equal(eviction(api),"pass");
  for(const x of Object.values(counts))assert(x>0);
  return {counts,offsets};
}
module.exports={run,bitTest,eviction,rotate};
