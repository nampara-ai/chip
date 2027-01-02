"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/invariant.js");
const node={kind:"machine",width:2,rows:[{next:0,delay:2,emit:true,matrix:[[1,0,1],[0,1,5]]}]};
const edge=(every,op,digit,value)=>({from:0,to:0,event:"pulse",every,phase:0,action:{op,digit,value}});
const main=compile({nodes:[node],wires:[edge(257,"xor",0,3),edge(263,"add",1,2)]});
const phase=main.session({reuse:false,uses:4});
const stats={compared:0};
const view=({state,hit})=>({state,hit});
function match(p,run,t,watch,route,s=p.initial()){
  const before=structuredClone(s),r=run(s,t,watch);
  assert.deepEqual(view(r),view(p.native(s,t,watch)));
  if(route)assert.equal(r.work.route,route);
  assert.deepEqual(before,s);
  stats.compared++;
}
match(main,phase.advance,16n);
match(main,phase.advance,17000n,null,"sparse");
match(main,phase.advance,800000n,null,"trajectory");
match(main,phase.advance,55000n,{node:0,event:"pulse"},"trajectory");
assert.equal(phase.info().reused,1);
const coupled=compile({nodes:[node],wires:[edge(101,"add",0,2),edge(107,"add",0,3)]});
const choice=coupled.session({reuse:false,profiles:1,uses:3});
match(coupled,choice.advance,350000n,null,"sparse");
const t=(1n<<3050n)+17n;
for(const j of [0,0,1,0]){
  const s=coupled.initial(),a=s.parts[0];
  a.rounds=a.pulses=BigInt(j);
  a.x[0]=j*7;
  const r=choice.advance(s,t),n=t/2n;
  assert.equal(r.work.route,"feedback");
  assert.deepEqual(r.state,{...s,t,counts:[101n,107n].map(d=>(n+BigInt(j))/d),
    parts:[{q:0,age:1,x:[Number((BigInt(j*7)+n+2n*((n+BigInt(j))/101n)+3n*((n+BigInt(j))/107n))&15n),
      Number(n*5n&15n)],pulses:n+BigInt(j),rounds:n+BigInt(j)}]});
  stats.compared++;
}
const info=choice.info();
assert.equal(info.declined,1);
assert.equal(info.residents,1);
assert.equal(info.reused,1);
assert.equal(info.proposals,4);
const withGoto=compile({nodes:[node],wires:[{...edge(31,"xor",0,0),action:{op:"goto",value:0}}]});
match(withGoto,withGoto.advance,100000n);
assert.equal(withGoto.info().proposals,0);
const quiet=compile({nodes:[node],wires:[]});
match(quiet,quiet.advance,8000n);
assert.throws(()=>main.session({uses:0}));
assert.throws(()=>main.session({profiles:0}));
assert.throws(()=>main.session({reuse:"no"}));
assert.throws(()=>phase.advance(main.initial(),1n<<4096n));
assert.throws(()=>phase.advance(main.initial(),-1n));
assert.throws(()=>phase.advance(main.initial(),15));
assert.throws(()=>phase.advance(main.initial(),500n,{node:0,event:"x"}));
console.log(JSON.stringify({...stats,invalid:7,proposals:info.proposals,declined:info.declined,reused:info.reused}));
