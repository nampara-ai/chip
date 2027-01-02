"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/axis.js");
const {smith,inside,closure,check}=require("../web/module.js");
const {certify}=require("../web/basis.js");
const {decompose,descriptor}=require("../web/coordinates.js");
const {solve,schedule}=require("../web/phases.js");
const {controls}=require("../../lattice/web/clocks.js");
const stats={members:0,congruences:0,descriptors:0,graphs:0,periods:0,stops:0,mutants:0};
const list=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
const room=()=>({steps:32768,work:48000000,space:4000000,tape:262144,lifts:131072});
function reject(f){
  assert.throws(f,RangeError);
  stats.mutants++;
}
function modules(){
  for(let j=0;j<256;j++){
    const a=[j>>4,j&15],b=[(j*3+2)&15,(j*9+4)&15];
    const data=smith(2,[a,b]),set=new Set();
    for(let x=0;x<16;x++)for(let y=0;y<16;y++)set.add(a.map((v,k)=>(v*x+b[k]*y)&15).join(","));
    for(let x=0;x<16;x++)for(let y=0;y<16;y++){
      assert.equal(inside(data,[x,y]),set.has(x+","+y));
      stats.members++;
    }
  }
  for(const op of ["add","set","xor"])for(let value=0;value<16;value++){
    const d=descriptor({op,digit:0,value});
    const output=x=>op==="set"?value:op==="add"?(x+value)&15:x^value;
    let divisors=0;
    for(let v=0;v<16;v++){
      assert.equal(list(16).every(x=>output((x+v)&15)===((output(x)+v)&15)),v%d.period===0);
      if(list(16).every(x=>(output(x)-x)%(v+1)===0)&&!(16%(v+1)))divisors=v+1;
      stats.descriptors++;
    }
    assert.equal(divisors,d.multiple);
  }
  for(let a=0;a<=19;a++)for(let m=1;m<=23;m++)for(let b=-m;b<=m;b++){
    const r=solve(BigInt(a),BigInt(b),BigInt(m));
    for(let j=0;j<2*m;j++){
      assert.equal(!!r&&j%Number(r.step)===Number(r.first),(a*j-b)%m===0);
      stats.congruences++;
    }
  }
}
function graphs(){
  for(let v=0;v<4096;v++){
    let j=0;
    const edges=list(4,i=>list(4).filter(k=>k!==i&&(v>>j++&1)));
    const terms=decompose(edges,list(4),room());
    const weights=[0,0,0,0];
    let total=0;
    for(const {ids,factor} of terms){
      total+=factor;
      for(const i of ids){
        weights[i]+=factor;
        assert(edges[i].every(k=>ids.includes(k)));
      }
    }
    assert([total,...weights].every(x=>x%16===1));
    stats.graphs++;
  }
}
const machine=(width,rows)=>({kind:"machine",width,rows});
const row=(matrix,next=0,emit=true,delay=1)=>({next,emit,delay,matrix});
const wire=(digit,every,phase=0,op="xor",value=3,from=0)=>({from,to:0,every,event:"pulse",action:{op,digit,value},phase});
function phases(){
  for(let m=1;m<=12;m++)for(let c=1;c<=8;c++){
    const spec={nodes:[machine(1,[row([[3,2]],1,false,2),row([[2,9]],2,true,3),row([[4,0]],0,true,4)]),
      machine(0,[row([],1,true,1),row([],2,true,c),row([],1,true,1)])],
      wires:[wire(0,m,m-1,"set",2,1)]};
    const p=compile(spec),s=p.initial(),w=p.program.wires[0];
    s.parts[1].pulses=BigInt(c);
    const {sources:[h,f]}=controls(p.program,s,room(),{groups:[]});
    const phases=schedule(h,f,w,s,room());
    const actual=new Set();
    for(let t=1,k=c;t<=1+9*m*(c+1);t++){
      if(t===1||(t-1)%(c+1)===c||(t-1)%(c+1)===0){
        if((++k+m-1)%m===0)actual.add(t%9<2?0:t%9<5?1:2);
      }
    }
    assert.deepEqual(phases,[...actual].sort());
    stats.periods++;
  }
}
function cases(){
  const wires=[wire(0,157),wire(1,167),wire(2,173)];
  const A=[[1,1,0,1],[0,1,1,3],[1,1,1,4]],B=[[0,15,1,3],[1,1,15,2],[15,0,1,1]];
  const first=machine(3,[row(A,1,false),row(B)]);
  const p=compile({nodes:[first],wires}),s=p.initial();
  s.parts[0].x=[3,5,7];
  const g=p.feedback(s),proof=g.proof()?.receivers[0];
  assert.equal(proof?.type,"Coordinates",JSON.stringify(g.cost()));
  assert.equal(proof.stages,2);
  assert(proof.edges.every(e=>!e.length));
  assert.equal(proof.basis,undefined);
  const fixed=closure(3,0,[0],[[[0,A],[0,B]]],room());
  assert(fixed.diag.every(d=>d===1));
  const a=proof.spaces[0],m=[a,...a.rest];
  const arcs=[[[1,A]],[[0,B]]];
  check(m,0,[0],arcs);
  const bad=structuredClone(m);bad[1].diag.fill(16);
  reject(()=>check(bad,0,[0],arcs));
  const C=structuredClone(arcs);C[0][0][1][2][0]++;
  reject(()=>check(m,0,[0],C));
  const p2=compile({nodes:[machine(4,[row([[3,0,0,0,7],[0,1,0,0,7],[0,0,5,0,8],[0,0,0,3,2]])])],wires});
  const b=p2.initial();b.parts[0].x=[9,0,0,11];
  const v=p2.feedback(b),claim=v.proof().receivers[0];
  assert.equal(claim.basis.length,3);
  const fake=structuredClone(claim.basis[0]);
  fake.O[0][2]=1;
  reject(()=>certify({ops:p2.program.nodes[0].rows},fake,room()));
  const p3=compile({nodes:[machine(3,[row([[1,0,1,2],[0,5,1,9],[0,0,1,3]])])],
    wires:[wire(0,1009),wire(1,1013),wire(2,1,0,"add",1)]});
  const r=p3.initial(),u=p3.feedback(r);
  assert(u.proof().receivers[0].terms.some(t=>t.factor===15&&t.ids.length===1));
  for(const [engine,law,x] of [[p,g,s],[p2,v,b],[p3,u,r]]){
    for(const n of [0,1,2,3,313,314,315,316,336,1009,1013,4095,7303,35127,119999]){
      assert.deepEqual(law.advance(x,BigInt(n)).state,engine.native(x,BigInt(n)).state);
      stats.stops++;
    }
    for(const key of ["tape","work","space"]){
      const y=engine.feedback(x,{[key]:1});
      assert(!y.info().accepted);
      assert.equal(y.proof(),null);
      assert(y.cost()[key]<=1);
      assert.deepEqual(y.advance(x,31n).state,engine.native(x,31n).state);
    }
  }
}
function nested(){
  const p=compile({nodes:[machine(2,[row([[1,0,1],[0,1,3]])])],
    wires:[wire(0,1000003,0,"set"),wire(0,1000033),wire(1,7)]});
  const s=p.initial(),g=p.feedback(s);
  const info=g.info();
  assert(info.accepted,info.reason);
  assert.deepEqual(info.local[0].widths,[1,1]);
  assert(info.local[0].components.some(c=>c.type==="Calendar"));
  const bad=structuredClone(s);
  bad.parts[0].x.pop();
  assert(!g.matches(bad));
  reject(()=>g.advance(bad,9n));
  const claim=g.proof();
  const changed=structuredClone(claim);
  changed.receivers[0].terms.find(t=>t.proof.type==="Calendar").proof.step++;
  reject(()=>p.verifyFeedback(s,changed));
  const verified=p.verifyFeedback(s,claim);
  for(const t of [1000002n,1000003n,1000032n,1000033n,1000034n]){
    assert.deepEqual(verified.advance(s,t).state,p.native(s,t).state);
    stats.stops++;
  }
}
modules();graphs();phases();cases();nested();
console.log(stats);
