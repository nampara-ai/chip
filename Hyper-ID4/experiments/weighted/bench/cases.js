"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {direct,tick,vector}=require("../../dispatch/tests/yard.js");
const Railway=require("../../dispatch/web/model.js");
const groups=["carry","borrow","delay","joint","signal"];
const suites={short:[73],cold:[131071],medium:Array(12).fill(4096),long:Array(6).fill(131071),
  mixed:[97,65535,1023,110003,513,2049,9973,33],deep:[1500001,2000003]};
const sha=s=>createHash("sha256").update(s).digest();
const digest=x=>sha(JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v)).toString("hex");
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function random(seed){
  let seq=0;
  return n=>Math.floor(n*sha(seed+"/"+seq++).readUInt32LE()/4294967296);
}
function canonical(r){
  return [r.elapsed,r.states.map(s=>[s.pc,s.regs,s.flags,s.ram]),r.hits.map(String),r.counts];
}
function signed(x){return x<8?x:x-16}
function step(s,op){
  const lo=op%16,k=op>>4;
  let delta=1;
  if(k===11){
    const q=s.ram[lo];
    s.regs=(s.regs&65520)+q;
    s.flags=(s.flags&10)+(q>=8?4:0)+(q===0?1:0);
  }else if(k===12)s.ram[lo]=s.regs%16;
  else if(k===15||k===13||k===14){
    if(k===15||s.flags&(k===13?1:2))delta=signed(lo);
  }else if(op===17||op===33){
    const x=s.regs%16,y=(s.regs>>4)%16,sign=op===17?1:-1;
    const v=x+sign*y,z=signed(x)+sign*signed(y),q=(v+16)%16;
    const carry=sign===1?v>=16:v>=0;
    s.flags=(carry?2:0)+(q>=8?4:0)+(q===0?1:0)+(z>7||z< -8?8:0);
    s.regs=(s.regs&65520)+q;
  }else assert.ok(op<16);
  s.pc=(s.pc+delta+256)%256;
}
function reference(board,start,budget){
  const states=structuredClone(start);
  const {devices,wires}=board;
  const counts=wires.map(()=>0),hits=states.map(()=>0n),raw=states.map(()=>0),payload=wires.map(()=>0);
  let elapsed=0,stop=false;
  while(elapsed<budget&&!stop){
    for(let i=0;i<states.length;i++){
      const s=states[i],d=devices[i],op=d.rom[s.pc];
      step(s,op);
      let mask=0;
      for(let j=0;j<d.watches.length;j++){
        const w=d.watches[j];
        if(op!==w.op[1])continue;
        if(w.regs&&(s.regs&15)!==w.regs[1])continue;
        if(w.ram&&(s.ram[w.ram[0][0]]&1)!==1)continue;
        mask+=1<<j;
      }
      raw[i]=mask;
      if(mask&&d.publish){
        hits[i]=BigInt(mask)&d.publish;
        if(hits[i])stop=true;
      }
    }
    for(let j=0;j<wires.length;j++){
      const w=wires[j];
      payload[j]=raw[w.source]&Number(w.trigger)?((states[w.source].regs%16)*w.scale+w.bias+256)%16:-1;
    }
    for(let j=0;j<wires.length;j++)if(payload[j]>=0){
      const w=wires[j],s=states[w.target];
      s.ram[w.digit]=w.mode==="set"?payload[j]:(s.ram[w.digit]+payload[j])%16;
      counts[j]++;
    }
    elapsed++;
  }
  return {states,counts,hits,elapsed};
}
function boardOf(seed,family,index){
  const draw=random(seed+"/"+family+"/"+index);
  const n=family==="joint"?2:1;
  const devices=[],starts=[],ports=[];
  for(let j=0;j<n;j++){
    const pool=Array.from({length:16},(_,i)=>i),p=Array.from({length:6},()=>pool.splice(draw(pool.length),1)[0]);
    const [x,y,z,w,gate]=p;
    ports.push(p);
    const counter=family==="carry"||family==="borrow";
    const pc=draw(256);
    const step=counter?1:2*draw(8)+1;
    const state={pc,regs:draw(256)*256+step*16+draw(16),flags:draw(16),ram:Array.from({length:16},()=>draw(16))};
    starts.push(state);
    const watches=[];
    let body,publish=0n;
    if(counter){
      const up=family==="carry",digits=4+index%2;
      body=Array.from({length:32},()=>draw(16));
      for(let i=0;i<digits;i++){
        const a=6*i;
        body.splice(a,3,176+p[i],up?17:33,192+p[i]);
        if(i+1<digits){
          body[a+3]=up?0xd3:0xe2;
          if(!up)body[a+4]=0xf2;
        }
      }
      for(let a=up?4:5;a<32;a+=6)body[a]=0xf0+Math.min(6,32-a);
    }else{
      const op=draw(2)?17:33;
      body=[176+x,op,192+x,0xe3,176+y,192+z,draw(16),draw(16)];
      if(family!=="joint")body.push(176+z,op,192+w,0xd3,176+w,192+y,draw(16),draw(16));
      watches.push({op:[255,192+x]});
      if(family==="signal"){
        watches.push({op:[255,192+x],regs:[15,draw(16)],ram:[[gate,1,1]]});
        publish=2n;
      }
    }
    const rom=Array.from({length:256},(_,k)=>body[(k+256-pc)%body.length]);
    devices.push({rom,watches,publish});
  }
  const wires=devices.flatMap((d,i)=>{
    if(!d.watches.length)return [];
    const target=(i+1)%n;
    return [{source:i,target,digit:ports[target][1],mode:draw(2)?"set":"add",field:"reg",index:0,
      scale:draw(2)?-1:1,bias:draw(16),trigger:1n}];
  });
  const inputs=[];
  for(let k=0;k<12;k++){
    const states=structuredClone(starts);
    for(let i=0;i<states.length;i++){
      const s=states[i],p=ports[i];
      const count=family==="carry"||family==="borrow"?4+index%2:family==="joint"?3:4;
      for(let j=0;j<count;j++)s.ram[p[j]]=draw(16);
      s.ram[p[0]]=(starts[i].ram[p[0]]+k)%16;
      if(family==="signal")s.ram[p[4]]=(index+k)%2;
      s.flags=draw(16);
    }
    inputs.push(states);
  }
  return {board:{devices,wires},inputs};
}
function rail(seed){
  const d=direct(),draw=random(seed+"/rail"),board=Railway.board(d.next,d.open,d.visibility),inputs=[];
  while(inputs.length<12){
    const y=direct();
    if(inputs.length){
      y.q.fill(0);
      for(let k=1+draw(15);k;k--)y.q[draw(8)]++;
      y.left=y.delay.map(draw);
    }
    if(!inputs.some(v=>digest(v.q)===digest(y.q)))inputs.push(y);
  }
  return {board,inputs};
}
function cases(seed){
  const all=[];
  for(const family of groups.concat("rail")){
    const control=family==="rail";
    for(let i=0;i<(control?1:4);i++){
      const {board,inputs}=control?rail(seed):boardOf(seed,family,i);
      for(const [regime,limits] of Object.entries(suites)){
        if(regime==="deep"&&(!["carry","borrow"].includes(family)||i!==1))continue;
        const queries=limits.map((limit,k)=>{
          if(!control){
            const states=inputs[k],expected=reference(board,states,limit);
            return {states,limit,expected};
          }
          const beats=Math.ceil(limit/27),d=structuredClone(inputs[k]),states=vector(d);
          tick(d,beats);
          const expected={elapsed:27*beats,states:vector(d),counts:d.sent,hits:d.sent.map(()=>0n)};
          return {states,limit:expected.elapsed,expected};
        });
        assert.equal(new Set(queries.map(q=>digest(q.states))).size,queries.length);
        const signature=digest(queries.map(q=>canonical(q.expected)));
        const descriptor=digest([board,queries.map(({states,limit})=>[states,limit])]);
        all.push({board,queries,family,regime,index:i,signature,descriptor});
      }
    }
  }
  return all;
}
module.exports={cases,canonical,digest,sum};
