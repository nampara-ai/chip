"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/concord.js");
const {quotient}=require("../web/signal.js");
const {allocation}=require("../web/feedback.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const machine=(delay,matrix)=>({kind:"machine",width:matrix.length,rows:[{delay,matrix,emit:true,next:0}]});
const wire=(digit,op,value,every,phase)=>({from:1,to:0,event:"pulse",action:{digit,op,value},every,phase});
const counts={direct:0,mutate:0,wide:0,split:0,order:0,covers:0,quotient:0};
const view=({state,hit})=>({state,hit});
function direct(p,s,t,law,w){
  const expected=view(p.native(s,t>1000000000n?1000000000n:t,w));
  assert.deepEqual(view(law.advance(s,t,w)),expected);
  assert.deepEqual(view(p.advance(s,t,w)),expected);
  counts.direct++;
}
function fanout(){
  const rates=[1,7,11,13,17];
  const w=rates.length;
  const M=list(w,i=>list(w+1,j=>j===w?2*i+3:+(i===j||!j)));
  const spec={nodes:[machine(67,M),machine(71,[])],wires:rates.map((d,j)=>wire(j,j?"xor":"add",1,d,j))};
  const p=compile(spec),s=p.initial();
  s.parts[0].x=[3,5,7,9,10];
  s.parts[0].age=62;s.parts[1].age=66;
  const law=p.feedback(s),proof=law.proof();
  assert.equal(law.cost().accepted,true);
  const terms=proof.inner.receivers[0].groups;
  assert.equal(terms.length,w);
  assert.equal(terms.find(g=>g.ids.length===1).factor,13);
  for(let j=1;j<w;j++){
    const term=terms.find(g=>g.ids.includes(j));
    assert.deepEqual(term.ids,[0,j]);
    assert.equal(term.word.phases,rates[j]);
  }
  for(const t of [0n,4n,5n,6n,71n,4777n,133337n])direct(p,s,t,law);
  for(const t of [4n,5n,6n,10n**18n])direct(p,s,t,law,{node:0,event:"pulse"});
  function project(j,t){
    const d=rates[j],seen=new Map();
    let [x,y]=[s.parts[0].x[0],s.parts[0].x[j]],k=0,age=62,first=true;
    while(t>0n){
      const key=[x,y,age,k,first].join("/");
      if(seen.has(key)){
        t%=seen.get(key)-t;
        if(!t)break;
        seen.clear();
      }
      seen.set(key,t);
      let duration=first?5:71;
      first=false;
      const hit=t>=BigInt(duration);
      if(!hit)duration=Number(t);
      t-=BigInt(duration);
      age+=duration;
      while(age>=67){
        age-=67;
        y=(y+x+2*j+3)&15;
        x=(x+3)&15;
      }
      if(hit){
        x=x+1&15;
        k=(k+1)%d;
        if((k+j)%d===0)y^=1;
      }
    }
    return [x,y];
  }
  for(const t of [143331n,10n**18n+1n,(1n<<4088n)+7n]){
    const r=law.advance(s,t).state;
    for(let j=1;j<w;j++){
      assert.deepEqual([r.parts[0].x[0],r.parts[0].x[j]],project(j,t));
      counts.wide++;
    }
    const a=t/3n;
    assert.deepEqual(p.advance(p.advance(s,a).state,t-a).state,r);
    counts.split++;
  }
  for(const key of ["factor","mod","ids","calendar","obs","word"]){
    const x=law.proof();
    delete x.inner.receivers[0].groups[0][key];
    assert.throws(()=>p.verifyFeedback(s,x));
    counts.mutate++;
  }
  const shift=structuredClone(s);
  shift.parts[1].pulses=shift.parts[1].rounds=1n;
  assert(!law.matches(shift));
  direct(p,shift,919n,law);
  const cap=p.feedback(s,{space:1});
  assert(!cap.cost().accepted);
  direct(p,s,201n,cap);
}
function packet(){
  const nodes=[machine(97,[[1,0,1],[1,1,3]]),machine(149,[])];
  const order=[wire(0,"xor",1,3,2),wire(1,"xor",1,5,4),wire(0,"add",1,3,2)];
  for(const wires of [order,order.slice().reverse()]){
    const p=compile({nodes,wires}),s=p.initial();
    const law=p.feedback(s);
    assert.equal(p.certificate().groups.length,0);
    const terms=law.proof().inner.receivers[0].groups;
    assert.deepEqual(terms.map(g=>g.ids),[[0,2],[1],[]]);
    assert.equal(terms[2].factor,15);
    counts.covers++;
    for(let j=0;j<16;j++){
      s.parts[0].x=[j,15-j];
      direct(p,s,149n,law);
      direct(p,s,76543n,law);
      assert.equal(law.advance(s,149n).state.parts[0].x[0],wires===order?((j+1^1)+1)&15:(j+2&15)^1);
      counts.order++;
    }
  }
}
function checkDual(){
  for(let d=1;d<=16;d*=2)for(let a=0;a<16;a++){
    const M=[[3,a,5],[7,8,1]];
    const q=quotient(2,[{digit:0,period:d}],[M],allocation({}));
    const buckets=new Map();
    for(let x=0;x<256;x++){
      const i=x&15,j=x>>4,k=q.key([i,j]);
      const v=[i%d,q.key([(3*i+a*j+5)&15,(7*i+8*j+1)&15])];
      if(buckets.has(k))assert.deepEqual(v,buckets.get(k));
      else buckets.set(k,v);
      assert.equal(q.key(q.represent(k)),k);
      counts.quotient++;
    }
    assert.equal(buckets.size,q.size);
  }
}
fanout();
packet();
checkDual();
console.log(JSON.stringify(counts));
