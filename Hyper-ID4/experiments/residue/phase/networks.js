"use strict";

const {createHash}=require("node:crypto");
const {isDeepStrictEqual:equal}=require("node:util");
const {compile}=require("./phase.js");

function sampler(seed,index){
  let stream=Buffer.alloc(0),block=0;
  return n=>{
    if(!stream.length)stream=createHash("sha256").update(`networks/${seed}/${index}/${block++}`).digest();
    const x=stream.readUInt32LE();
    stream=stream.subarray(4);
    return x%n;
  };
}

function shuffle(xs,draw){
  for(let i=xs.length-1;i>0;i--){
    const j=draw(i+1);
    [xs[i],xs[j]]=[xs[j],xs[i]];
  }
  return xs;
}

function machine(delay,emit,widths,draw){
  const width=widths.reduce((a,b)=>a+b,0);
  const matrix=Array.from({length:width},()=>Array(width+1).fill(0));
  const slots=shuffle(matrix.map((_,i)=>i),draw),ports=[];
  for(const size of widths){
    const group=slots.splice(0,size);
    ports.push(group[draw(size)]);
    for(const [i,row] of group.entries()){
      for(const [j,col] of group.entries()){
        matrix[row][col]=i<j?2+2*draw(7):i===j?draw(16):1+draw(15);
      }
      matrix[row][width]=draw(16);
    }
  }
  return {ports,node:{kind:"machine",width,rows:[{delay,emit,next:0,matrix}]}};
}

function generate(seed,index){
  const draw=sampler(seed,index),scale=1+index%4;
  const delays=shuffle([2,3,4,6],draw).map(n=>n*scale);
  const machines=delays.map((d,i)=>machine(d,i!==3,i<2?shuffle([1,2,3],draw):[i===2?2:3],draw));
  const nodes=machines.map(m=>m.node);
  const anchor=nodes.map(()=> (1n<<BigInt(130+draw(120)))+BigInt(draw(100000)));
  const wires=[];
  for(let to=0;to<2;to++){
    const ops=shuffle(["xor","add","set"],draw);
    for(let from=0;from<3;from++){
      const every=12*scale*(1+draw(4))/delays[from];
      const phase=every-1-Number(anchor[from]%BigInt(every));
      const digit=machines[to].ports[from],op=ops[from];
      const value=op==="xor"?[1,2,3,4,5,6,9,10,11,12,13,14][draw(12)]:op==="add"?1+draw(15):draw(16);
      wires.push({from,to,event:"pulse",every,phase,action:{op,value,digit}});
    }
  }
  shuffle(wires,draw);
  const states=[0,1].map(shift=>{
    const base=(1n<<BigInt(300+draw(100)))+BigInt(draw(100000));
    const parts=nodes.map(({width},i)=>{
      const age=shift?draw(delays[i]-1):delays[i]-1;
      const pulses=anchor[i]+BigInt(shift),rounds=pulses+base+BigInt(draw(90));
      const x=Array.from({length:width},()=>draw(16));
      return {q:0,age,x,pulses,rounds};
    });
    return {parts,t:base*9n,calls:base,clocks:base*7n,counts:wires.map(()=>base+BigInt(draw(1000)))};
  });
  const span=144*scale;
  const power=1n<<BigInt([257,1023,2047,4095][index%4]);
  const giant=(power/BigInt(span)+1n+BigInt(draw(512)))*BigInt(span);
  return {spec:{nodes,wires},states,span,giant};
}

function tick({nodes,wires},s){
  ++s.t;
  const pulses=nodes.map(({rows:[row]},i)=>{
    const part=s.parts[i];
    if(++part.age<row.delay)return false;
    part.age=0;
    ++part.rounds;
    part.x=row.matrix.map(line=>{
      let value=line[part.x.length];
      for(let j=0;j<part.x.length;j++)value+=line[j]*part.x[j];
      return value%16;
    });
    if(row.emit)++part.pulses;
    return row.emit;
  });
  for(const [i,w] of wires.entries()){
    if(!pulses[w.from]||(s.parts[w.from].pulses+BigInt(w.phase))%BigInt(w.every))continue;
    const x=s.parts[w.to].x,{op,digit,value}=w.action;
    if(op==="set")x[digit]=value;
    else if(op==="xor")x[digit]^=value;
    else x[digit]=(x[digit]+value)%16;
    ++s.counts[i];
  }
  return pulses;
}

function literal(spec,entry,dt,watch){
  const state=structuredClone(entry);
  for(let t=0;t<dt;t++){
    const pulses=tick(spec,state);
    if(watch&&pulses[watch.node])return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}

function signature(spec,s){
  return JSON.stringify([s.parts.map(p=>[p.age,p.x]),
    spec.wires.map(w=>Number(s.parts[w.from].pulses%BigInt(w.every)))]);
}

function orbit(spec,entry,span,dt){
  const s=structuredClone(entry),seen=new Map();
  for(let lap=0;lap<=600;lap++){
    const key=signature(spec,s),old=seen.get(key);
    if(old){
      const period=s.t-old.t,remaining=entry.t+dt-s.t;
      const copies=remaining/period;
      s.t+=period*copies;
      for(const [i,p] of s.parts.entries()){
        p.rounds+=(p.rounds-old.parts[i].rounds)*copies;
        p.pulses+=(p.pulses-old.parts[i].pulses)*copies;
      }
      s.counts=s.counts.map((n,i)=>n+(n-old.counts[i])*copies);
      return {laps:lap,answer:literal(spec,s,Number(remaining%period))};
    }
    seen.set(key,structuredClone(s));
    for(let j=0;j<span;j++)tick(spec,s);
  }
  throw Error("whole network exceeded 600 spans");
}

function controls(spec){
  const variants={};
  for(const name of ["stride","coupling","width","goto"])variants[name]=structuredClone(spec);
  const w=variants.stride.wires.find(w=>spec.nodes[w.from].rows[0].delay%spec.nodes[w.to].rows[0].delay);
  ++w.every;
  const [a,b]=spec.wires.filter(w=>w.to===0);
  variants.coupling.nodes[0].rows[0].matrix[a.action.digit][b.action.digit]=5;
  const row=variants.width.nodes[0].rows[0],digit=a.action.digit;
  const links=row.matrix[digit].slice(0,-1).filter((v,i)=>v&&i!==digit).length;
  for(let i=links;i<3;i++){
    for(const line of row.matrix)line.splice(line.length-1,0,0);
    row.matrix.push(Array(row.matrix[0].length).fill(0));
    row.matrix[digit][variants.width.nodes[0].width++]=1;
  }
  variants.goto.wires[0].action={op:"goto",value:0};
  return variants;
}

function trials(spec,s,span,giant){
  const tests=[];
  for(const t of [0,1,2,span-1,span,span+1,3*span+11])tests.push({dt:BigInt(t)});
  for(const [node,m] of spec.nodes.entries()){
    const watch={node,event:"pulse"},row=m.rows[0],d=row.delay-s.parts[node].age;
    for(const t of row.emit?[d-1,d,d+1]:[span+3])tests.push({dt:BigInt(t),watch});
  }
  tests.push({dt:giant,large:true},{dt:giant+1n,large:true,watch:{node:3,event:"pulse"}});
  return tests;
}

function run(seed){
  const graphs=24;
  const result={seed,graphs,accepted:0,verified:0,complete:0,
    bounded:{planned:graphs*34,nativeAgreed:0,passed:0},
    giant:{planned:graphs*4,passed:0,maxLaps:0},
    controls:{planned:graphs*4,rejected:0},refusals:[],failures:[]};
  for(let index=0;index<graphs;index++){
    const {spec,states,span,giant}=generate(seed,index);
    const fail=(where,why)=>result.failures.push({index,where,why:String(why)});
    const before=result.failures.length;
    for(const [name,bad] of Object.entries(controls(spec))){
      try{
        const law=compile(bad).phase();
        if(law.accepted===false)++result.controls.rejected;
        else fail(name,"missing refusal");
      }catch(e){fail(name,e);}
    }
    let plan,checked;
    try{
      plan=compile(structuredClone(spec));
      const law=plan.phase();
      if(law.accepted===true){
        ++result.accepted;
        checked=plan.verifyPhase(structuredClone(law.proof()));
        if(checked?.accepted===true)++result.verified;
        else{checked=null;fail("verify","unaccepted reconstruction");}
      }else result.refusals.push({index,reason:String(law.reason)});
    }catch(e){fail("build",e);}
    for(const [origin,s] of states.entries()){
      let far;
      try{
        const {laps,answer}=orbit(spec,s,span,giant);
        result.giant.maxLaps=Math.max(result.giant.maxLaps,laps);
        far=answer;
      }catch(e){fail(`orbit/${origin}`,e);}
      for(const [id,{dt,watch,large}] of trials(spec,s,span,giant).entries()){
        const where=`${origin}/${id}`;
        try{
          const expected=large?(far&&literal(spec,far.state,Number(dt-giant),watch)):literal(spec,s,Number(dt),watch);
          if(!expected)continue;
          if(!large){
            if(!plan)continue;
            const actual=plan.native(structuredClone(s),dt,structuredClone(watch));
            if(!equal({state:actual.state,hit:actual.hit},expected)){fail(where,"native mismatch");continue;}
            ++result.bounded.nativeAgreed;
          }
          if(!checked)continue;
          const input=structuredClone(s);
          const out=checked.advance(input,dt,structuredClone(watch));
          if(out.work?.route!=="phase")fail(where,"route "+out.work?.route);
          else if(!equal(input,s))fail(where,"input mutated");
          else if(!equal({state:out.state,hit:out.hit},expected))fail(where,"endpoint mismatch");
          else ++result[large?"giant":"bounded"].passed;
        }catch(e){fail(where,e);}
      }
    }
    if(checked&&before===result.failures.length)++result.complete;
  }
  return result;
}

const seed=process.argv[2];
if(process.argv.length!==3||!/^[0-9a-f]{32}$/i.test(seed))throw Error("expected one 32-hex seed");
const result=run(seed.toLowerCase());
console.log(JSON.stringify(result));
if(result.complete!==result.graphs)process.exitCode=1;
