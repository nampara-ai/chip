"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
const {charge,Refusal,islands,discover,check,frame}=require("../../helix/web/clock.js");
const {gaps}=require("./gaps.js");
const {execute}=require("../../helix/web/fiber.js");
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
const lcm=(a,b)=>a/gcd(a,b)*b;
const max=(a,b)=>a>b?a:b;
function position(t,head,span){
  const n=t>head?(t-head)/span:0n;
  return [n,t-n*span];
}
function source(track,clock){
  const {ops,changes}=track,head=BigInt(clock.lead),period=BigInt(clock.end)-head;
  const entry=frame(changes,clock.lead),pulses=BigInt(track.pulses-entry.pulses);
  const rounds=BigInt(track.rounds-entry.rounds);
  const row=[],pulse=[];
  for(const f of changes){
    if(f.rounds===row.length)continue;
    ensure(f.rounds===row.length+1&&f.pos===f.rounds,"row index");
    row.push(BigInt(f.t));
    if(ops[f.pos-1].emit)pulse.push(BigInt(f.t));
  }
  ensure(pulse.length===track.pulses&&row.length===track.rounds,"pulse index");
  function at(t){
    const [n,r]=position(t,head,period);
    const f=frame(changes,Number(r));
    return {q:f.q,age:Number(r)-f.base,pulses:BigInt(f.pulses)+n*pulses,rounds:BigInt(f.rounds)+n*rounds};
  }
  function event(k,seq,pre,delta){
    const [n,r]=position(k-1n,BigInt(pre),delta);
    return [seq[Number(r)]+n*period,Number(r)];
  }
  const arrival=k=>event(k,pulse,entry.pulses,pulses)[0];
  const completion=k=>event(k,row,entry.rounds,rounds);
  return {at,arrival,completion,head,period,pulses,rounds,ops,first:pulse[0]};
}
function controls(program,s,budget,proof){
  const {nodes,wires}=program,ports=[],incoming=nodes.map(()=>[]),sources=[];
  wires.forEach((w,j)=>{
    if(w.action.op==="goto")ports.push(j);
    else incoming[w.to].push(j);
  });
  const clockGraph={nodes,wires:ports.map(j=>wires[j])};
  for(const group of islands(clockGraph)){
    const clock=discover(clockGraph,s,group,budget);
    const table=check(clockGraph,s,group,clock);
    for(const [i,u] of table)sources[i]=source(u,clock);
    proof.groups.push({...group,clock});
  }
  return {sources,incoming};
}
function reserve(budget,count){
  if(count>BigInt(budget.tape))throw new Refusal("tape limit");
  charge(budget,"tape",Number(count));
}
function upper(tape,t){
  let l=0,r=tape.length;
  while(l<r){
    const m=(l+r)>>>1;
    if(tape[m].t<=t)l=m+1;
    else r=m;
  }
  return l;
}
function receiver(i,{sources,incoming},{wires},s,budget,compile){
  const home=sources[i],edges=[];
  let {head,period}=home;
  for(const j of incoming[i]){
    const w=wires[j],src=sources[w.from],d=BigInt(w.every);
    const r=src.pulses?d/gcd(d,src.pulses):1n;
    head=max(head,src.head);
    if(src.pulses)period=lcm(period,r*src.period);
    edges.push({j,r});
  }
  const end=head+period,tape=[];
  const count=home.at(end).rounds;
  const loads=[];
  let selected=0n;
  for(const {j} of edges){
    const w=wires[j],src=sources[w.from],d=BigInt(w.every);
    const v=s.parts[w.from].pulses+BigInt(w.phase);
    const due=src.at(end).pulses,total=(due+v)/d-v/d;
    selected+=total;
    loads.push({j,w,src,d,v,due,total});
  }
  reserve(budget,selected);
  const compressed=count>BigInt(budget.tape)||count>2048n&&count>16n*(selected+1n);
  let range;
  if(compressed)range=gaps(home,s.parts[i].x.length,count,budget);
  else{
    reserve(budget,count);
    for(let k=1n;k<=count;k++){
      const [t,index]=home.completion(k);
      tape.push({t,j:-1,op:home.ops[index]});
    }
  }
  for(const {j,w,src,d,v,due,total} of loads){
    const before=tape.length;
    for(let k=d-v%d;k<=due;k+=d){
      const t=src.arrival(k);
      ensure(t<=end&&src.at(t).pulses===k&&src.at(t-1n).pulses===k-1n,"arrival");
      tape.push({t,j,op:w.action});
    }
    ensure(BigInt(tape.length-before)===total,"missing delivery");
  }
  tape.sort((x,y)=>x.t<y.t?-1:x.t>y.t?1:x.j-y.j);
  if(compressed){
    const deliveries=tape.splice(0);
    let cursor=0n;
    function flush(t){
      const next=home.at(t).rounds;
      if(next===cursor)return;
      reserve(budget,1n);
      const matrix=range(cursor,next,true);
      tape.push({t,j:-1,op:{matrix}});
      cursor=next;
    }
    for(const e of deliveries){
      if(e.t>head&&cursor<home.at(head).rounds)flush(head);
      flush(e.t);
      tape.push(e);
    }
    if(cursor<home.at(head).rounds)flush(head);
    flush(end);
  }
  const ops=tape.map(e=>e.op),cut=upper(tape,head),x=s.parts[i].x;
  const start=execute(ops,x,0,cut);
  const law=compile(ops.slice(cut),start,budget);
  function advance(x,t){
    const [n,u]=position(t,head,period),last=upper(tape,u);
    let y;
    if(!n)y=execute(ops,x,0,last);
    else{
      const a=cut?execute(ops,x,0,cut):x;
      const z=law.advance(a,n);
      y=last===cut?z.slice():execute(ops,z,cut,last);
    }
    if(compressed){
      const a=last?tape[last-1].t:0n;
      const matrix=range(home.at(a).rounds,home.at(u).rounds,false);
      if(matrix)y=execute([{matrix}],y);
    }
    return y;
  }
  const info={head,period,compressed,depth:law.proof.depth,ops:tape.length,type:law.proof.type};
  const proof={head,period,edges,cut,compressed,events:tape.map(e=>compressed&&e.j<0?[e.t,e.j,e.op.matrix]:[e.t,e.j]),effect:law.proof};
  const settle=head+period*BigInt(law.proof.settle);
  return {advance,info,proof,guard:law.guard,settle};
}
module.exports={controls,receiver};
