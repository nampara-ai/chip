"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/invariant.js");
const node=rows=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(delay,next,emit,matrix=[])=>({delay,next,emit,matrix});
const edge=(from,every,phase,op,digit,value)=>({from,to:0,event:"pulse",every,phase,action:{op,digit,value}});
const watch=node=>({node,event:"pulse"});
const view=({state,hit})=>({state,hit});
const stats={native:0,wide:0,proofs:0,budget:0,negative:0,guards:0,invalid:0};
const giant=(1n<<4095n)+393n;

function clocks(){
  const receiver=node([
    row(3,1,true,[[5,0,3],[7,2,5]]),
    row(3,2,false,[[3,0,9],[5,1,7]]),
    row(5,1,true,[[7,0,13],[1,2,11]])
  ]);
  const late=node([row(1,1,true),row(1,2,true),row(4,3,true),row(4,4,true),row(7,5,true),
    row(6,6,false),row(3,7,true),row(2,6,true)]);
  const tail=node([row(2,1,true),row(3,2,true),row(5,3,true),row(8,4,true),row(8,5,true),row(7,5,false)]);
  const silent=node([row(11,0,false)]);
  const wires=[
    edge(0,991,990,"add",0,3),edge(0,997,996,"xor",1,7),edge(0,1009,1008,"set",1,6),
    edge(1,2,1,"add",0,7),edge(2,1,0,"add",0,13),edge(1,6,5,"add",1,5)
  ];
  return {nodes:[receiver,late,tail,silent],wires};
}

function initial(p){
  const s=p.initial();
  s.t=(1n<<153n)+5n;
  s.clocks=19n;
  s.calls=23n;
  s.counts.fill(1n<<95n);
  const base=991n*997n*1009n*6n*(1n<<80n);
  for(const a of s.parts){
    a.pulses=base;
    a.rounds=3n*base;
  }
  s.parts[0].age=1;
  s.parts[0].x=[6,9];
  return s;
}

function compact(){
  const receiver=node([row(1,0,true,[[3,0,1],[1,2,7]])]);
  const wires=[
    edge(0,999999937,999999926,"add",0,7),edge(0,999999929,999999918,"add",0,3),
    edge(0,999999893,999999882,"xor",1,5),edge(0,999999883,999999872,"set",1,12)
  ];
  return {nodes:[receiver],wires};
}

function reference(spec,s,t){
  const state=structuredClone(s),p=state.parts[0],pow=k=>[1,3,9,11][Number(k&3n)];
  const cut=t>4n?t-4n:0n;
  let x=pow(cut)*p.x[0],z=cut?0:p.x[1];
  function add(first,step,value){
    for(let j=0n;j<4n;j++){
      const at=first+j*step;
      if(at>cut)break;
      const count=1n+(cut-at)/(4n*step);
      x+=Number(count&15n)*pow(cut-at)*value;
    }
  }
  add(1n,1n,1);
  for(const [j,{every,phase,action}] of spec.wires.entries()){
    const b=p.pulses+BigInt(phase),d=BigInt(every);
    if(!action.digit)add(d-b%d,d,action.value);
    state.counts[j]+=(b+t)/d-b/d;
  }
  x&=15;
  for(let u=cut+1n;u<=t;u++){
    z=(x+2*z+7)&15;
    x=(3*x+1)&15;
    for(const {every,phase,action} of spec.wires){
      if((p.pulses+u+BigInt(phase))%BigInt(every))continue;
      if(!action.digit)x=(x+action.value)&15;
      else if(action.op==="set")z=action.value&15;
      else z^=action.value;
    }
  }
  p.x=[x,z];
  p.q=0;
  p.age=0;
  p.pulses+=t;
  p.rounds+=t;
  state.t+=t;
  return {state,hit:null};
}

function checked(law,s,t,w,expected){
  const before=structuredClone(s),a=law.advance(s,t,w);
  assert.deepEqual(view(a),expected);
  assert.equal(a.work.route,"feedback");
  assert.equal(a.work.cuts,0);
  assert.deepEqual(before,s);
}

function native(p,law,s,t,w){
  const a=p.native(s,t,w);
  assert.equal(a.work.skipped,0n);
  checked(law,s,t,w,view(a));
  stats.native++;
}

function wide(spec,law,s,t){
  checked(law,s,t,undefined,reference(spec,s,t));
  stats.wide++;
}

function fixed(){
  const spec=clocks(),p=compile(spec),s=initial(p),saved=structuredClone(s);
  const law=p.feedback(s),probe=p.probe(s,{steps:32}),inspected=probe.feedback(s);
  assert(law.cost().accepted&&probe.cost().accepted&&inspected.cost().accepted);
  const main=law.proof(),claim=inspected.proof();
  assert.equal(claim.probed.steps,32);
  const {type,order,rank,pre,lap,depth,single,streams}=main.receivers[0];
  assert.deepEqual([type,order,rank,pre,lap,depth,single,streams],["Observer",4,1,1,2,1,6,5]);
  assert.deepEqual(main.groups.map(g=>g.clock.lead),[2,23,26,0]);
  const checkedLaw=p.verifyFeedback(s,main),checkedProbe=p.verifyFeedback(s,claim);
  for(const runner of [law,checkedLaw,inspected,checkedProbe]){
    for(let t=0n;t<91n;t++)native(p,runner,s,t);
    for(const t of [501n,7921n,7922n,7970n,8066n,8599n,34567n])native(p,runner,s,t);
    for(const i of [0,1,2,3]){
      for(const t of [1n,2n,4000n])native(p,runner,s,t,watch(i));
    }
    checked(runner,s,giant,watch(0),view(p.native(s,2n,watch(0))));
  }
  const tie=law.advance(s,2n,watch(0));
  assert.equal(tie.hit.t,s.t+2n);
  assert.equal(tie.state.parts[0].x[1],6);
  const reversed=compile({...spec,wires:spec.wires.slice().reverse()});
  assert.equal(reversed.native(s,2n).state.parts[0].x[1],1);
  for(const mutate of [
    c=>c.receivers[0].P[0][0]^=4,c=>c.receivers[0].A[0][0]^=8,c=>c.receivers[0].single--,
    c=>c.receivers[0].streams++,c=>c.receivers[0].dims[0]++,c=>c.receivers[0].retain--,
    c=>c.groups[1].clock.lead++,c=>c.entry.phases[0]++,c=>c.program.wires[1].phase--
  ])for(const source of [main,claim]){
    const bad=structuredClone(source);
    mutate(bad);
    assert.throws(()=>p.verifyFeedback(s,bad));
    stats.proofs++;
  }
  const changed=structuredClone(s);
  changed.parts[0].x=[15,3];
  changed.parts[0].pulses+=991n*997n*1009n;
  changed.parts[1].pulses+=6n;
  changed.t+=57n;
  changed.counts[3]+=92n;
  assert(probe.matches(changed)&&checkedLaw.matches(changed));
  native(p,probe.feedback(changed),changed,10031n);
  native(p,checkedProbe,changed,40001n);
  for(const mutate of [v=>v.parts[0].pulses++,v=>v.parts[1].pulses+=2n,v=>v.parts[0].age=0,v=>v.parts[1].q=6]){
    const a=structuredClone(s);
    mutate(a);
    for(const o of [probe,law,inspected,checkedProbe])assert.equal(o.matches(a),false);
    assert.throws(()=>probe.feedback(a));
    assert.throws(()=>p.verifyFeedback(a,claim));
    assert.deepEqual(view(law.advance(a,301n)),view(p.native(a,301n)));
    const fresh=p.feedback(a);
    assert(fresh.cost().accepted);
    native(p,fresh,a,10001n);
    stats.guards++;
  }
  const bill=law.cost();
  for(const k of ["space","work","steps","tape"]){
    const cap={[k]:bill[k]-1},limited=p.feedback(s,cap);
    assert.equal(limited.cost().accepted,false);
    assert(limited.cost().reason);
    assert.equal(limited.proof(),null);
    assert(limited.cost()[k]<=cap[k]);
    assert.throws(()=>p.verifyFeedback(s,main,cap));
    assert(p.feedback(s,{[k]:bill[k]}).cost().accepted);
    stats.budget++;
  }
  const blocked=p.probe(s,{steps:1});
  assert(!blocked.cost().accepted&&!blocked.matches(s));
  assert.throws(()=>blocked.feedback(s));
  assert.equal(inspected.matches({...s,counts:[]}),false);
  for(const invalid of [
    ()=>law.advance(s,-1n),()=>law.advance(s,0),()=>law.advance(s,(1n<<4096n)-s.t,watch(0)),
    ()=>law.advance(s,1n,{node:2,event:"blocked"}),()=>law.advance(s,1n,watch(4)),
    ()=>law.advance({...s,parts:[]},1n),()=>p.feedback(s,{tape:0}),()=>p.feedback(s,{other:5}),
    ()=>p.probe(s,{space:4000001}),()=>p.verifyFeedback(s,{...claim,probed:{steps:1}}),
    ()=>p.verifyFeedback(s,{...main,type:"Residue"}),()=>p.session({profiles:0})
  ]){
    assert.throws(invalid);
    stats.invalid++;
  }
  assert.deepEqual(s,saved);
  assert.deepEqual(main,law.proof());
  assert.deepEqual(claim,inspected.proof());
}

function giantTests(){
  const spec=compact(),p=compile(spec),s=p.initial(),session=p.session({profiles:1});
  s.t=1n<<133n;
  s.parts[0].x=[8,7];
  const law=p.feedback(s);
  assert.equal(law.info().local[0].type,"Observer");
  const product=spec.wires.reduce((v,w)=>v*BigInt(w.every),1n);
  const tie=11n+product*((1n<<1201n)+51n);
  for(const t of [0n,1n,10n,11n,12n,321n,3200n]){
    assert.deepEqual(reference(spec,s,t),view(p.native(s,t)));
    native(p,law,s,t);
  }
  for(const t of [10n**18n,tie-1n,tie,tie+1n,giant,(1n<<4096n)-1n-s.t])wide(spec,law,s,t);
  const before=reference(spec,s,tie-1n).state;
  const end=reference(spec,s,tie).state;
  assert.deepEqual(view(p.native(before,1n,watch(0))),{state:end,hit:{...watch(0),t:end.t,lanes:[]}});
  assert(end.counts.every((v,i)=>v===before.counts[i]+1n));
  wide(spec,session,s,tie);
  const a=session.info();
  assert.equal(a.declined,1);
  assert.equal(a.residents,1);
  const changed=structuredClone(s);
  changed.parts[0].x=[1,4];
  changed.parts[0].rounds=product+3n;
  changed.parts[0].pulses=product;
  wide(spec,session,changed,giant);
  assert.equal(session.info().reused,1);
  changed.parts[0].pulses++;
  wide(spec,session,changed,giant);
  assert.equal(session.info().proposals,a.proposals+1);
  wide(spec,session,s,tie+1n);
  assert.equal(session.info().proposals,a.proposals+2);
  assert.equal(session.info().residents,1);
  assert.equal(session.info().routes.feedback,4);
  assert.equal(session.info().requests,4);
  wide(spec,p,s,giant);
  assert.equal(p.info().residents,1);
}

function failures(){
  for(const change of [
    g=>g.wires[2].action.digit=0,g=>g.wires[3].action.digit=0,
    g=>g.nodes[0].rows[0].matrix[0][1]=4,g=>g.nodes[0].rows[0].matrix[1][1]=3
  ]){
    const spec=compact();
    change(spec);
    const p=compile(spec),s=p.initial(),law=p.feedback(s,{work:40000,space:10000,tape:256});
    assert.equal(law.cost().accepted,false);
    assert.equal(law.proof(),null);
    assert(law.cost().reason);
    assert.deepEqual(view(law.advance(s,99n)),view(p.native(s,99n)));
    stats.negative++;
  }
}

function zeros(){
  const spec=compact();
  spec.nodes[0].rows[0].next=-0;
  spec.wires[3].action.value=-0;
  const p=compile(spec),s=p.initial();
  s.parts[0].q=-0;
  s.parts[0].age=-0;
  s.parts[0].x=[-0,-0];
  const law=p.feedback(s);
  assert.equal(law.info().local[0].type,"Observer");
  for(const t of [0n,1n,11n,12n])native(p,law,s,t);
  const a=law.advance(s,11n).state.parts[0];
  assert.equal(a.q,0);
  assert.equal(a.x[1],0);
  const tie=11n+spec.wires.reduce((v,w)=>v*BigInt(w.every),1n);
  wide(spec,law,s,tie);
}

fixed();
giantTests();
failures();
zeros();
console.log(JSON.stringify(stats));
