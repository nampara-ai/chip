"use strict";
const assert=require("node:assert/strict");
const S=require("../web/strata.js");
const {draw}=require("../lab/depth.js");
const wire=(from,to,action,every=1,phase=0)=>({from,to,action,event:"pulse",every,phase});
const op=(op,value)=>({op,value,digit:0}),go=value=>({op:"goto",value});
const row=(delay,emit,next=0,k=3)=>({delay,emit,next,matrix:[[k,2,5],[1,5,6]]});
const m=(...rows)=>({kind:"machine",width:2,rows});
const tally={mutants:0,comparisons:0,declined:0};
const same=(r,w)=>{
  assert.deepEqual(r.state,w.state);assert.deepEqual(r.hit,w.hit);
  tally.comparisons++;
};
function test(p,s,n,depth){
  const g=p.hierarchy(s);
  assert(g.info().accepted);
  assert.equal(g.info().depth,depth);
  const checked=p.verify(s,g.proof());
  for(const x of [s,p.edit(s,n-1,op("add",13))]){
    for(let i=0;i<n;i++){
      const watch={node:i,event:"pulse"};
      const ref=p.direct(x,3000n,watch);
      same(g.advance(x,3000n,watch),ref);
      if(ref.hit)same(checked.advance(x,ref.hit.t-x.t-1n,watch),p.direct(x,ref.hit.t-x.t-1n,watch));
    }
    for(let j=0;j<100;j++){
      const dt=BigInt(j*j*31%3001);
      same(checked.advance(x,dt),p.native(x,dt));
    }
    const z=p.edit(x,n-1,go(1));
    same(g.advance(z,99n),p.direct(z,99n));
  }
  return g;
}
function coupled(){
  const a=m(row(3,true,1),row(14,false)),b=m(row(5,true,1),row(20,false));
  const c=m(row(11,false),row(2,true)),d=m(row(9,false),row(4,true));
  const spec={nodes:[a,b,c,d],wires:[wire(0,1,go(0)),wire(1,0,go(0)),
    wire(0,2,go(1),2,1),wire(1,2,op("set",7),3,2),wire(2,3,go(1),5),
    wire(2,3,op("xor",7),5),wire(0,3,op("add",2),6,4)]};
  const p=S.compile(spec),s=p.initial();
  s.t=773n;
  const g=test(p,s,4,3);
  const t=(1n<<256n)+87n;
  same(g.advance(s,t),p.orbit(s,t));
  const mutations=[
    c=>c.cores[0].claim.counts[0]++,c=>c.cores[0].output[0].times[0]++,
    c=>c.cores[0].nodes.reverse(),c=>c.layers[0].inputs.pop(),
    c=>c.layers[1].law.lead++,c=>c.layers[0].law.period++,
    c=>c.layers[1].law.entries.find(e=>e.ids.length>1).ids.reverse(),
    c=>c.layers[0].law.entries[0].t++,c=>c.layers[0].law.prefix[0].age++,
    c=>c.layers[1].law.lap.at(-1).matrix[1][2]^=1,
    c=>c.layers[1].law.lap.at(-1).pulses++,c=>c.layers[1].law.lap.at(-1).rounds++,
    c=>c.program.wires[3].phase=0,c=>c.entry[0][0]++,c=>c.layers.reverse(),c=>c.type="flat"
  ];
  for(const mutate of mutations){
    const a=g.proof();mutate(a);
    assert.throws(()=>p.verify(s,a));tally.mutants++;
  }
  const h=p.hierarchy(s,{signals:1});
  assert(!h.info().accepted);
  assert.equal(h.proof(),null);same(h.advance(s,223n),p.direct(s,223n));
  tally.declined++;
}
function taps(){
  const nodes=[m(row(4,true,1),row(6,false,2),row(2,true,1)),m(row(7,true)),
    m(row(3,false,1),row(5,true,1)),m(row(2,true,1),row(4,true))];
  const wires=[wire(0,2,go(1),2),wire(1,2,go(0),4),wire(1,2,op("add",8),2,0),wire(1,2,op("set",2),4),
    wire(0,2,op("add",1)),wire(2,3,op("set",11),7,6),wire(2,3,op("xor",8))];
  const p=S.compile({nodes,wires}),s=p.initial();
  s.parts[1].age=3;s.parts[2].pulses=s.parts[2].rounds=5n;
  test(p,s,4,3);
}
function silent(){
  const nodes=[m(row(5,true,1),row(6,false,1)),m(row(5,true),row(11,true))];
  const p=S.compile({nodes,wires:[wire(0,1,go(1)),wire(0,1,op("xor",15))]});
  test(p,p.initial(),2,2);
  const g=draw("bounded",2);
  const q=S.compile(g.spec),r=q.hierarchy(q.initial(),{cells:4});
  assert.equal(r.info().accepted,false);tally.declined++;
}
coupled();taps();silent();
console.log(JSON.stringify(tally));
