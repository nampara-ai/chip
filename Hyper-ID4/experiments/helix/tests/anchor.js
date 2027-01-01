"use strict";
const assert=require("node:assert/strict");
const S=require("../../strata/web/strata.js");
const {anchor,verifyAnchor,probeAnchor}=require("../web/anchor.js");
const row=(delay,next,emit,matrix)=>({delay,next,emit,matrix});
const one=(delay,a=1,b=1)=>({kind:"machine",width:1,rows:[row(delay,0,true,[[a,b]])]});
const link=(from,to,every,phase,action)=>({from,to,event:"pulse",every,phase,action});
const jump=value=>({op:"goto",value});
const write=(op,value,digit=0)=>({op,value,digit});
const totals={checked:0,tight:0,improved:0,mutants:0,rejections:0};
function check(actual,expected){
  assert.deepEqual(actual.state,expected.state);
  assert.deepEqual(actual.hit,expected.hit);
  totals.checked++;
}
function refuses(run,kind){
  assert.throws(run,kind);
  totals.rejections++;
}
function scalars(){
  const t=(1n<<3103n)+17n;
  for(let a=0;a<16;a++)for(let b=0;b<16;b++){
    const p=S.compile({nodes:[one(1,a,b)],wires:[]});
    for(let seed=0;seed<16;seed++){
      const s=p.initial(),x=s.parts[0].x;
      x[0]=seed;
      const orbit=[];
      let v=seed;
      while(!orbit.includes(v)){
        orbit.push(v);
        v=(a*v+b)%16;
      }
      const start=BigInt(orbit.indexOf(v)),period=BigInt(orbit.length)-start;
      const g=anchor(p,s,97n),i=g.info();
      assert.equal(i.width,1);
      assert.equal(i.controlLead,0n);
      assert.equal(i.controlPeriod,1n);
      assert.equal(i.bound,4n);
      assert.equal(i.period%period,0n);
      assert(i.lead>=start&&i.lead<=4n);
      assert.equal(i.lead,i.originalLead<4n?i.originalLead:4n);
      if(i.lead<i.originalLead)totals.improved++;
      const expected=p.initial();
      expected.t=expected.parts[0].pulses=expected.parts[0].rounds=t;
      expected.parts[0].x[0]=orbit[Number(start+(t-start)%period)];
      const y=g.advance(s,t);
      assert.equal(y.work.route,"anchor");
      assert.equal(BigInt(y.work.cuts),i.lead+(t-i.lead)%i.period);
      assert.equal(y.work.skipped+BigInt(y.work.cuts),t);
      check(y,{state:expected,hit:null});
      const at=i.lead+i.period;
      check(g.advance(s,at),p.direct(s,at));
    }
  }
  assert(totals.improved>0);
}
function sharp(){
  for(let w=1;w<=16;w++){
    const matrix=Array.from({length:w},(_,i)=>{
      const a=Array(w+1).fill(0);
      a[(i+1)%w]=i+1===w?2:1;
      return a;
    });
    const n={kind:"machine",width:w,rows:[row(1,0,false,matrix)]};
    const p=S.compile({nodes:[n,one(1,1,0)],wires:[]});
    const s=p.initial();
    s.parts[0].x[w-1]=1;
    const g=anchor(p,s,512n),date=4n*BigInt(w),info=g.info();
    assert.equal(info.lead,date);
    assert.equal(info.width,w);
    assert.equal(info.period,1n);
    assert.equal(p.direct(s,date-1n).state.parts[0].x[0],8);
    assert.deepEqual(p.direct(s,date).state.parts[0].x,Array(w).fill(0));
    for(const t of [date-1n,date,date+1n,date+78n])check(g.advance(s,t),p.direct(s,t));
    totals.tight++;
  }
}
function phases(){
  const spec={nodes:[one(2),one(3),{kind:"machine",width:2,rows:[
    row(1,1,false,[[0,1,3],[1,0,4]]),row(4,0,true,[[0,2,4],[1,0,0]])]}],
    wires:[link(0,2,3,2,jump(1)),link(1,2,2,1,jump(0)),
      link(0,2,5,0,write("xor",7)),link(2,2,2,1,write("add",6,1)),link(1,0,6,1,write("set",11))]};
  const p=S.compile(spec),s=p.initial();
  s.t=100n;
  s.parts[0].age=1;s.parts[1].age=2;
  s.parts[0].pulses=s.parts[0].rounds=79n;
  const input=structuredClone(s),probe=probeAnchor(p,input,50000n);
  check(probe.answer,p.native(s,50000n));
  input.parts[0].x[0]++;
  probe.answer.work.period=1n;
  probe.answer.state.parts[0].x[0]^=1;
  const g=probe.build(),h=verifyAnchor(p,s,g.proof());
  const {lead,bound,width,controlPeriod,controlLead,period,originalLead}=g.info();
  assert.equal(width,2);
  assert.equal(bound,controlLead+8n*controlPeriod);
  assert(bound<originalLead&&lead===bound);
  const u=structuredClone(s),big=1n<<2048n;
  u.t+=big;u.calls+=big;u.clocks+=big;
  u.counts.fill(big);
  for(const c of u.parts){
    c.pulses+=big*30n;
    c.rounds+=big*31n;
  }
  const proof=h.proof();
  assert.deepEqual(verifyAnchor(p,u,proof).proof(),proof);
  for(const t of [0n,1n,lead,lead+period-1n,lead+period,lead+2n*period+1n]){
    for(const start of [s,u]){
      const z=g.advance(start,t);
      check(z,p.direct(start,t));
      check(h.advance(start,t),z);
      assert.equal(z.work.route==="anchor",t>=lead+period);
    }
  }
  for(const node of [0,1,2]){
    const watch={node,event:"pulse"},t=5000n;
    check(g.advance(u,t,watch),p.direct(u,t,watch));
  }
  for(const edit of [z=>z.parts[0].pulses--,z=>z.parts[0].age--,
    z=>z.parts[2].q++,z=>z.parts[1].x[0]^=1]){
    const z=structuredClone(u);
    edit(z);
    const t=5000n;
    assert(!h.eligible(z,t));
    const out=h.advance(z,t);
    assert.notEqual(out.work.route,"anchor");
    check(out,p.direct(z,t));
    refuses(()=>verifyAnchor(p,z,proof),/anchor: invalid proof/);
  }
  for(const mutate of [x=>x.lead++,x=>x.bound++,x=>x.originalLead++,
    x=>x.width++,x=>x.controlLead++,x=>x.controlPeriod++,x=>x.period++,x=>x.controlCuts++,
    x=>x.program.wires.reverse(),x=>x.program.nodes[1].rows[0].matrix[0][0]^=1,
    x=>x.entry.residues[0]++,x=>x.entry.states[1].x[0]^=1,x=>x.type="other"]){
    const c=g.proof();
    mutate(c);
    assert.throws(()=>verifyAnchor(p,s,c),/anchor: invalid proof/);
    totals.mutants++;
  }
  assert.deepEqual(g.proof(),proof);
  const bad=structuredClone(s);
  bad.t=(1n<<4096n)-1n;
  refuses(()=>g.advance(bad,5000n),/time overflow/);
  const q=S.compile({...spec,wires:spec.wires.slice().reverse()});
  refuses(()=>verifyAnchor(q,s,proof),/anchor: invalid proof/);
}
function ties(){
  const nodes=Array.from({length:33},()=>one(1,0,3));
  nodes.push({kind:"machine",width:1,rows:[row(3,1,true,[[1,0]]),row(4,0,false,[[1,0]])]});
  const wires=Array.from({length:129},(_,i)=>link(i%33,33,1,0,
    i===63?jump(1):i===128?jump(0):write(i%2?"add":"set",1)));
  const watch={node:33,event:"pulse"};
  for(const ws of [wires,wires.slice().reverse()]){
    const p=S.compile({nodes,wires:ws}),s=p.initial();
    const g=anchor(p,s,500n);
    const z=g.advance(s,231n);
    assert.equal(z.work.route,"anchor");
    assert.equal(z.state.parts[33].q,ws.at(-1).action.op==="goto"?0:1);
    check(z,p.direct(s,231n));
    check(g.advance(s,231n,watch),p.direct(s,231n,watch));
  }
  const m={kind:"machine",width:0,rows:Array.from({length:256},(_,j)=>row(1,(j+1)%256,true,[]))};
  const p=S.compile({nodes:[m],wires:[]}),s=p.initial();
  const g=anchor(p,s,1024n);
  assert.equal(g.info().controlPeriod,256n);
  check(g.advance(s,2047n),p.direct(s,2047n));
}
function limits(){
  const p=S.compile({nodes:[one(3,1,0)],wires:[]}),s=p.initial();
  const probe=probeAnchor(p,s,2n);
  check(probe.answer,p.direct(s,2n));
  refuses(probe.build,/anchor: no return/);
  refuses(()=>anchor(p,s,1000000001n),/anchor: budget/);
  const g=anchor(p,s,3n);
  check(g.advance(s,6n),p.direct(s,6n));
  const cell=S.compile({nodes:[{kind:"cell",config:{period:3,lanes:[{period:1,capacity:2}]}}],wires:[]});
  refuses(()=>anchor(cell,cell.initial(),120n),/anchor: unsupported node/);
  const zero=S.compile({nodes:[{kind:"machine",width:0,rows:[row(1000000000,0,true,[])]}],wires:[]});
  const z=zero.initial(),large=1000000000n;
  const a=anchor(zero,z,large);
  assert.equal(a.info().bound,0n);
  const five=zero.initial();
  five.t=5n*large+11n;
  five.parts[0].age=11;
  five.parts[0].rounds=five.parts[0].pulses=5n;
  check(a.advance(z,five.t),{state:five,hit:null});
  for(let value=0;value<16;value++){
    const q=S.compile({nodes:[one(1)],wires:[link(0,0,1,0,write("xor",value))]});
    const x=q.initial();
    if([0,7,8,15].includes(value))check(anchor(q,x,200n).advance(x,701n),q.direct(x,701n));
    else refuses(()=>anchor(q,x,200n),/anchor: nonlinear command/);
  }
}
scalars();
sharp();
phases();
ties();
limits();
console.log(JSON.stringify(totals));
