"use strict";
const assert=require("node:assert/strict");
const {create,bits}=require("../web/diagram.js");
const {analyze,reduce}=require("../web/factor.js");
const orbit=require("../web/orbits.js");
let seed=215731;
const random=n=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>8)%n;
const cfg={erase:true,split:true,symmetry:true,limit:128,slots:128};
function verify(rows,m,stats){
  const d=create();
  function diagram(f,i=0,x=0){
    return i===m?d.leaf(f(rows[x])):d.node(i,diagram(f,i+1,x),diagram(f,i+1,x+(1<<i)));
  }
  const next=bits.map((b,i)=>i>=m?d.inputs[i]:diagram(r=>(r.to>>i)&1));
  const rewards=[diagram(r=>r.t),diagram(r=>r.p),diagram(r=>r.c)];
  const trace={d,next,hit:diagram(r=>r.hit),rewards};
  const model=analyze(trace,cfg),index=orbit.create(trace,model,cfg);
  stats.tables++;
  for(const g of model.components){
    for(let set=1;set<(1<<g.rank);set++){
      let mask=0n,image=0n;
      for(const [j,r] of g.basis.entries())if(set&(1<<j)){mask^=r.mask;image^=r.image}
      assert(mask&&reduce(g.basis,image).rest===0n);
      rows.forEach((r,x)=>{
        const alt=rows[x^Number(mask)];
        assert.deepEqual({...alt,to:r.to},r);
        assert.equal(BigInt(r.to^alt.to)&model.active,image);
        stats.translations++;
      });
    }
  }
  for(let x=0;x<rows.length;x++){
    const start=BigInt(x)|(1n<<71n);
    let k=x,stop=null;
    const seen=new Map(),states=[],sums=[[0n,0n,0n]];
    while(!seen.has(k)){
      const r=rows[k];
      if(stop===null&&r.hit)stop=BigInt(states.length);
      seen.set(k,states.length);
      states.push(k);
      sums.push([r.t,r.p,r.c].map((a,j)=>sums.at(-1)[j]+BigInt(a)));
      k=r.to;
    }
    const base=seen.get(k),period=states.length-base;
    const gain=sums.at(-1).map((a,i)=>a-sums[base][i]);
    function oracle(n){
      const cycles=n<BigInt(base)?0n:(n-BigInt(base))/BigInt(period);
      const i=Number(n-cycles*BigInt(period));
      const amounts=sums[i].map((v,j)=>v+cycles*gain[j]);
      return {y:BigInt(states[i])|(1n<<71n),n,amounts};
    }
    function check(u,round,expected){
      const {y,amounts,n,stop:hit}=index.solve(start,u,round);
      assert.deepEqual({y,n,amounts},expected);
      assert.equal(hit,stop);
      stats.queries++;
    }
    for(const target of [0n,1n,2n,BigInt(random(130)),BigInt(states.length),BigInt(base),(1n<<200n)+BigInt(x)]){
      const n=stop===null||stop>target?target:stop;
      const ans=oracle(n);
      check(target,true,ans);
      check(ans.amounts[0],false,ans);
      check(oracle(n+1n).amounts[0]-1n,false,ans);
      if(n)check(ans.amounts[0]-1n,false,oracle(n-1n));
    }
  }
  return model;
}
function run(){
  const stats={tables:0,translations:0,queries:0,powers:0};
  const d=create(),next=d.inputs.slice(),rewards=[d.inputs.slice(0,4).reduce(d.plus,1)];
  next.splice(0,4,d.inputs[1],0,d.inputs[3],0);
  const trace={d,next,rewards,hit:0},model=analyze(trace,cfg);
  const limited=()=>orbit.create(trace,model,{...cfg,slots:4});
  const cache=limited();
  cache.solve(2n,30n,true);
  const warm=cache.solve(8n,30n,true),cold=limited().solve(8n,30n,true);
  assert.equal(warm.work.rows,4);assert.equal(warm.work.reused,1);
  assert.equal(warm.y,cold.y);assert.deepEqual(warm.amounts,cold.amounts);
  function table(m,to,t=()=>1,p=()=>0,c=()=>0,hit=()=>0){
    return verify(Array.from({length:1<<m},(_,x)=>({to:to(x),t:t(x),p:p(x),c:c(x),hit:hit(x)})),m,stats);
  }
  const chain=table(4,x=>((x>>1)|(((x&1)&(x>>1))<<3)));
  assert.equal(chain.rank,0);
  const clock=x=>8-(x&1)+2*((x>>2)&1);
  const move=x=>((x+1)&3)|((x+4)&12);
  for(const [event,len] of [[x=>Number((x&3)===0||(x&12)===0),2],[x=>Number(!(x&5)),1]]){
    const r=table(4,move,clock,x=>x&1,x=>x>>2,event);
    assert.equal(r.components.length,len);
  }
  const a=table(4,move,x=>1+((x&1)&(x>>2)));
  assert.equal(a.components.length,1);
  for(let z=0;z<160;z++){
    const m=2+random(5),n=1<<m;
    const map=Array.from({length:m},()=>random(n)),b=random(n);
    const lin=x=>map.reduce((v,y,i)=>v^((x>>i)&1?y:0),0);
    const basis=map.map((y,i)=>({mask:bits[i],pivot:bits[i],image:BigInt(y)}));
    for(let x=0;x<n;x++){
      const ticks=random(512);
      let y=x;
      for(let j=0;j<ticks;j++)y=lin(y)^b;
      assert.equal(orbit.power(basis,BigInt(x),BigInt(ticks),BigInt(b)),BigInt(y));
      stats.powers++;
    }
    if(z%4===0)table(m,x=>lin(x)^b);
    if(z%4===1)table(m,x=>lin(x)^b,x=>1+(x&1));
    if(z%4===2)table(m,x=>random(n),x=>1+random(256),x=>random(256),x=>random(100),x=>Number(!random(11)));
    if(z%4===3)table(m,x=>(x+1)%n,x=>1+random(256),x=>random(256),x=>random(100));
  }
  return stats;
}
if(require.main===module)console.log(JSON.stringify(run()));
