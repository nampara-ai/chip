"use strict";
const assert=require("node:assert/strict");
const F=require("../web/fabric.js");
const Dispatch=require("../../dispatch/web/compiler.js");
const Continuity=require("../../continuity/web/continuity.js");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const phases=["set","xor","add"];
const value=(x,mode,y)=>mode==="add"?(x+y)%16:mode==="xor"?x^y:y;
function generator(seed){
  let s=seed>>>0;
  return n=>{
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    return Math.floor(s/4294967296*n);
  };
}
function clocks(){
  let pairs=0,checks=0,words=0,wide=0;
  for(let a=1;a<=12;a++)for(let b=1;b<=12;b++){
    for(let p=0;p<a;p++)for(let q=0;q<b;q++){
      const c=F.compose(F.divider(a,p),F.divider(b,q));
      let n=0,u=p,v=q;
      for(let t=0;t<=a*b*2+3;t++){
        if(t&&++u===a){
          u=0;
          if(++v===b){v=0;n++;assert.equal(c.select(n),BigInt(t))}
        }
        assert.equal(c.count(t),BigInt(n));
        assert.equal(c.phaseAt(t),BigInt(u+a*v));
        checks++;
      }
      pairs++;
    }
  }
  for(let length=1;length<=8;length++)for(let mask=0;mask<2**length;mask++){
    const pattern=list(length,i=>mask>>i&1);
    const c=F.gate(F.divider(3,1),pattern);
    pattern.fill(0);
    let rank=0;
    for(let t=1;t<=9*length;t++){
      if(t%3===2&&(mask>>((t-2)/3%length)&1)){
        rank++;
        assert.equal(c.select(rank),BigInt(t));
      }
      assert.equal(c.count(t),BigInt(rank));
      checks++;
    }
    if(!mask)assert.equal(c.next(0),null);
    words++;
  }
  const chain=F.compose(F.gate(F.gaps([7n,3n,4n,6n]),[0,1,1]),F.gaps([3,5,1]));
  for(const n of [53n,80n,128n,512n,1024n])for(let j=0n;j<128n;j++){
    const k=(1n<<n)+j,t=chain.select(k);
    assert.equal(chain.count(t),k);
    assert.equal(chain.count(t-1n),k-1n);
    assert.equal(chain.next(t-1n),t);
    assert.equal(chain.count(t+chain.period),k+chain.pulses);
    wide++;
  }
  return {pairs,checks,words,wide};
}
function nibble(){
  let valid=0,triples=0;
  const a=F.divider(2,1),b=F.divider(2,0);
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    const plan=F.compile({size:1,wires:[
      {clock:a,digit:0,mode:"add",value:i},
      {clock:b,digit:0,mode:"xor",value:j}
    ]});
    let same=true;
    for(let x=0;x<16;x++){
      const ab=((x+i)&15)^j,ba=((x^j)+i)&15;
      assert.equal(plan.run([x],0,2).ram[0],ab);
      assert.equal(plan.run([x],1,3).ram[0],ba);
      if(ab!==ba)same=false;
      triples++;
    }
    assert.equal(plan.info().channels[0].commuting,same);
    if(same)valid++;
  }
  assert.equal(valid,80);
  return {valid,triples};
}
function reference(spec,available,input,from,to,edits){
  const counts=spec.wires.map(()=>0n);
  let ram=input.slice(),observed=input.slice(),hits=[],reads=[],at=from;
  for(let t=from+1;t<=to;t++){
    at=t;
    const active=w=>available.get(w.clock)[t];
    const payloads=[];
    for(const [i,w] of spec.wires.entries())if(active(w)){
      const n=w.source===undefined?w.value:(ram[w.source]*(w.scale??1)+(w.bias??0))&15;
      payloads.push({w,n});
      counts[i]++;
      if(w.publish)hits.push(i);
    }
    for(const [id,r] of spec.reads.entries())if(active(r))reads.push({id,digit:r.digit,value:ram[r.digit]});
    for(const mode of phases)for(const {w,n} of payloads)if(w.mode===mode)ram[w.digit]=value(ram[w.digit],mode,n);
    observed=ram.slice();
    for(const e of edits)if(e.at===t)ram[e.digit]=e.value;
    if(hits.length||reads.length)break;
  }
  return {ram,observed,counts,reads,hits,at:BigInt(at),elapsed:BigInt(at-from),
    status:hits.length?"published":reads.length?"read":"deadline"};
}
function compare(actual,expected){
  const {work,...receipt}=actual;
  assert.deepEqual(receipt,expected);
  assert.equal(work.clockPulses,expected.counts.reduce((a,b)=>a+b,0n));
  return actual;
}
function dispatch(random){
  const wires=[],watches=[],bus=[];
  let publish=0n;
  for(let i=0;i<15;i++){
    const mode=phases[random(3)],period=2**(1+random(7)),phase=random(period);
    const digit=random(4),index=random(4),bias=random(256)-128,scale=i%3?0:random(11)-5;
    const trigger=1n<<BigInt(i),visible=i===14&&random(2)===1;
    if(visible)publish|=trigger;
    watches.push({pc:[period-1,(-phase)&(period-1)]});
    wires.push({source:0,target:0,trigger,index,field:"ram",bias,scale,digit,mode});
    bus.push({clock:F.divider(period,phase),digit,mode,source:index,scale,bias,publish:visible});
  }
  const spec=[{rom:[0],watches,publish}],plan=F.compile({size:16,wires:bus});
  const dense=Dispatch.compile(spec,wires,"dense");
  const scalar=Continuity.compile(spec,wires,"scalar",{native:false});
  const ram=list(16,()=>random(16)),from=random(500);
  let checks=0;
  for(const n of [0,1,2,3,4,7,12,31,64,128,512]){
    const q=plan.run(ram,from,from+n);
    for(const engine of [dense,scalar]){
      const r=engine.run([{pc:from%256,regs:0,flags:0,ram}],n);
      assert.deepEqual(q.ram,r.states[0].ram);
      assert.equal(q.elapsed,BigInt(r.elapsed));
      assert.deepEqual(q.counts,r.counts.map(BigInt));
      assert.equal(q.hits.reduce((s,i)=>s|1n<<BigInt(i),0n),r.hits[0]);
      assert.equal(Number(q.at%256n),r.states[0].pc);
      checks++;
    }
  }
  return checks;
}
function gates(random,limit,available){
  const bits=list(limit+1,()=>false);
  let c=F.divider(1),pulses=list(limit,i=>i+1);
  const depth=1+random(5);
  for(let j=0;j<depth;j++){
    const choice=random(3);
    if(choice===0){
      const d=1+random(4),phase=random(d);
      c=F.compose(c,F.divider(d,phase));
      pulses=pulses.filter((_,i)=>(i+phase+1)%d===0);
    }else if(choice===1){
      const pattern=list(1+random(8),()=>random(2));
      c=F.gate(c,pattern);
      pulses=pulses.filter((_,i)=>pattern[i%pattern.length]);
    }else{
      const times=list(1+random(5),()=>1+random(3));
      c=F.compose(c,F.gaps(times));
      let n=0,d=times[0];
      pulses=pulses.filter(()=>{
        if(--d)return false;
        d=times[++n%times.length];
        return true;
      });
    }
  }
  for(let i=0;i<pulses.length;i++){
    bits[pulses[i]]=true;
    assert.equal(c.select(i+1),BigInt(pulses[i]));
  }
  let n=0;
  for(let t=0;t<=limit;t++){
    if(bits[t])n++;
    assert.equal(c.count(t),BigInt(n));
  }
  available.set(c,bits);
  return c;
}
function mixed(random){
  const size=2+random(7),from=random(65),to=from+64+random(96);
  const input=list(size,()=>random(16)),available=new Map();
  const calendar=list(4+random(6),()=>gates(random,to,available));
  const make=()=>({digit:random(size),clock:calendar[random(calendar.length)]});
  const spec={size,wires:list(3+random(12),()=>({
    ...make(),mode:phases[random(3)],publish:!random(12),
    ...(random(3)?{value:random(16)}:{source:random(size),scale:random(15)-7,bias:random(23)-11})
  })),reads:list(random(3),make)};
  const edits=list(2+random(8),()=>({at:from+1+random(to-from),digit:random(size),value:random(16)})).sort((a,b)=>a.at-b.at);
  const plan=F.compile(spec);
  let queries=0,publications=0,reads=0,editsApplied=0,dynamic=0;
  const check=(s,start,end)=>{
    const slice=edits.filter(e=>e.at>start&&e.at<=end);
    const r=compare(plan.run(s,start,end,slice),reference(spec,available,s,start,end,slice));
    queries++;
    return r;
  };
  for(let i=from;i<=from+24;i++)check(input,from,i);
  const whole=check(input,from,to);
  let t=from,ram=input,counts=spec.wires.map(()=>0n);
  while(t<to){
    const r=check(ram,t,to);
    assert(r.at>BigInt(t));
    publications+=Number(r.hits.length!==0);
    reads+=Number(r.reads.length!==0);
    dynamic+=r.work.dynamic;
    editsApplied+=r.work.edits;
    t=Number(r.at);
    ram=r.ram;
    counts=counts.map((x,i)=>x+r.counts[i]);
  }
  assert.equal(editsApplied,edits.length);
  const uninterrupted={size,wires:spec.wires.map(w=>({...w,publish:false})),reads:[]};
  const free=F.compile(uninterrupted);
  const unrestricted=compare(free.run(input,from,to,edits),reference(uninterrupted,available,input,from,to,edits));
  assert.deepEqual(ram,unrestricted.ram);
  assert.deepEqual(counts,unrestricted.counts);
  const pause=from+random(to-from+1),before=free.run(input,from,pause,edits.filter(e=>e.at<=pause));
  const tail=edits.filter(e=>e.at>pause),resume=free.run(before.ram,pause,to,tail);
  assert.deepEqual(resume.ram,ram);
  assert.deepEqual(resume.counts.map((n,i)=>n+before.counts[i]),counts);
  const fork=before.ram.slice();
  fork[random(size)]^=1+random(15);
  compare(free.run(fork,pause,to,tail),reference(uninterrupted,available,fork,pause,to,tail));
  assert.deepEqual(plan.run(input,from,to,edits),whole);
  return {checks:queries+5,publications,reads,editsApplied,dynamic};
}
function distant(random){
  const a=2+random(5),b=2+random(5),p=random(a),q=random(b);
  const spec={size:1,wires:[
    {clock:F.divider(a,p),digit:0,mode:"add",value:2*random(8)+1},
    {clock:F.divider(b,q),digit:0,mode:"xor",value:2*random(8)+1}
  ]};
  const from=random(200),period=a*b,tail=random(period),copies=(1n<<BigInt(75+random(280)))+BigInt(random(200));
  const plan=F.compile(spec);
  const pulse=(t,i)=>(t+(i?q:p))%(i?b:a)===0;
  function direct(x,k){
    for(let t=from+1;t<=from+k;t++){
      if(pulse(t,1))x^=spec.wires[1].value;
      if(pulse(t,0))x=(x+spec.wires[0].value)%16;
    }
    return x;
  }
  const initial=random(16),lap=[initial];
  let y=direct(initial,period);
  while(!lap.includes(y)){
    lap.push(y);
    y=direct(y,period);
  }
  const start=lap.indexOf(y);
  const residue=start+Number((copies-BigInt(start))%BigInt(lap.length-start));
  const expected=direct(lap[residue],tail);
  const counts=[0,1].map(i=>{
    let n=0n;
    for(let t=from+1;t<=from+tail;t++)if(pulse(t,i))n++;
    return n+copies*BigInt(i?a:b);
  });
  const r=plan.run([initial],from,BigInt(from+tail)+copies*BigInt(period));
  assert.equal(r.ram[0],expected);
  assert.deepEqual(r.counts,counts);
  assert(r.work.squares>0);
  return r.work.squares;
}
function board(random,full=false){
  const count=2+random(3),links=[];
  const devices=list(count,i=>{
    const length=4+random(4),lead=1+random(5);
    const rom=list(length+lead,j=>j===length+lead-1?240|(17-length):random(4)===0?(i%2?208:224)+2:random(16));
    rom[lead+length-2]=0;
    const watches=[{op:[240,240]},{pc:[3,random(4)]},{op:[15,random(16)]},{pc:[31,random(32)]}];
    return {rom,watches,publish:full?0n:!random(3)?1n<<BigInt(random(4)):0n};
  });
  const input=list(count,()=>({pc:random(3),regs:random(65536),flags:random(16),ram:list(16,()=>random(16))}));
  for(let i=0;i<15;i++){
    const field=["ram","ram","reg","flags","pc"][random(5)];
    const index=field==="flags"?0:random(field==="pc"?2:4);
    links.push({source:random(count),target:random(count),mode:phases[random(3)],trigger:BigInt(1+random(15)),
      digit:random(4),field,index,scale:field==="pc"?0:random(15)-7,bias:random(256)-128});
  }
  const plan=F.compileBoard(devices,links),dense=Dispatch.compile(devices,links,"dense");
  let checks=0;
  const times=full?list(257,i=>i):[0,1,2,7,17,150,257];
  for(const t of times){
    const got=plan.run(input,t),expected=dense.run(input,t);
    for(const key of ["states","counts","hits","elapsed"])assert.deepEqual(got[key],expected[key]);
    const big=plan.runBig(input,BigInt(t));
    assert.deepEqual(big.states,got.states);
    assert.deepEqual(big.hits,got.hits);
    assert.deepEqual(big.counts,got.counts.map(BigInt));
    assert.equal(big.elapsed,BigInt(got.elapsed));
    checks++;
  }
  assert.equal(plan.info().builds,1);
  for(const key of ["ram","flags","pc","regs"]){
    if(key==="ram")input[0].ram[0]^=15;
    else input[0][key]^=1;
    const expected=dense.run(input,73),got=plan.run(input,73);
    for(const k of ["states","counts","hits","elapsed"])assert.deepEqual(got[k],expected[k]);
    checks++;
  }
  assert.equal(plan.info().builds,4);
  return checks;
}
function boardControls(){
  const devices=[
    {rom:[0,0,0,255],watches:[{pc:[255,3]}],publish:0n},
    {rom:[0,0,254],watches:[{pc:[255,0]}],publish:0n}
  ];
  const links=[
    {source:0,target:1,field:"reg",index:0,scale:1,bias:3,mode:"add",digit:0,trigger:1n},
    {source:1,target:1,field:"flags",index:0,scale:1,bias:5,mode:"xor",digit:0,trigger:1n}
  ];
  const s=devices.map(()=>({pc:0,regs:0,flags:0,ram:Array(16).fill(0)}));
  const plan=F.compileBoard(devices,links);
  const dense=Dispatch.compile(devices,links,"dense");
  const prefix=dense.run(s,2).states;
  let x=prefix,n=0n;
  do{
    x=dense.run(x,6).states;
    n+=6n;
    assert(n<=96n);
  }while(x[1].ram[0]!==prefix[1].ram[0]);
  assert.deepEqual(x,prefix);
  const t=(1n<<160n)+123n;
  const r=plan.runBig(s,t);
  assert.deepEqual(r.states,dense.run(prefix,Number((t-2n)%n)).states);
  assert.deepEqual(r.counts,[(t-1n)/2n,t/3n]);
  assert.equal(r.elapsed,t);
  assert(r.work.parts.some(p=>p.squares>0));
  devices[0].rom[0]=192;
  assert.throws(()=>F.compileBoard(devices,links),F.Refusal);
  assert.deepEqual(plan.runBig(s,t).states,r.states);
  devices[0].rom[0]=0;
  devices[0].watches.push({ram:[[0,1,1]]});
  assert.throws(()=>F.compileBoard(devices,links),TypeError);
  devices[0].watches.pop();
  links[0].field="pc";
  assert.throws(()=>F.compileBoard(devices,links),F.Refusal);
  return {scalarPeriod:Number(n),ticks:String(t)};
}
function campaign(seed,draws=64){
  assert(Number.isInteger(seed)&&seed>=0&&seed<2**32);
  assert(Number.isSafeInteger(draws)&&draws>=1);
  const random=generator(seed),stats={seed,draws,checks:0,publications:0,reads:0,editsApplied:0,dynamic:0,dispatchChecks:0,boardChecks:0,distant:0,squares:0};
  for(let i=0;i<draws;i++){
    const r=mixed(random);
    for(const k in r)stats[k]+=r[k];
    stats.dispatchChecks+=dispatch(random);
    stats.boardChecks+=board(random);
    stats.squares+=distant(random);
    stats.distant++;
  }
  return stats;
}
function controls(){
  const clock=F.divider(1),w={clock,digit:0,mode:"add",value:1};
  assert.throws(()=>F.divider(1,1),RangeError);
  assert.throws(()=>F.divider(Number.MAX_SAFE_INTEGER+1),RangeError);
  assert.throws(()=>F.gate(clock,[1,2]),RangeError);
  assert.throws(()=>F.gaps([0n]),RangeError);
  assert.throws(()=>F.gaps([1n<<4096n]),F.Refusal);
  assert.throws(()=>F.compose({count:()=>0n},clock),TypeError);
  assert.throws(()=>clock.select(0),RangeError);
  assert.throws(()=>clock.count(-1),RangeError);
  assert.throws(()=>F.compile({size:1,wires:[{...w,source:0}]}),TypeError);
  assert.throws(()=>F.compile({size:1,wires:[{...w,masked:true}]}),TypeError);
  assert.throws(()=>F.compile({size:1,wires:[{...w,clock:{...clock,select:()=>0n}}]}),TypeError);
  assert.throws(()=>F.compile({size:1,wires:[{...w,digit:1}]}),RangeError);
  const plan=F.compile({size:1,wires:[w]});
  w.value=5;
  assert.deepEqual(plan.run([0],0,1).ram,[1]);
  assert.throws(()=>plan.run([16],0,1),RangeError);
  assert.throws(()=>plan.run([0],0,1,[{digit:0,value:1,at:0}]),RangeError);
  assert.throws(()=>plan.run([0],0,4,[{digit:0,value:1,at:3},{digit:0,value:1,at:2}]),RangeError);
  const input=[3,6,8];
  const wires=[
    {clock,digit:0,mode:"set",source:1},
    {clock,digit:1,mode:"set",source:0,publish:true},
    {clock,digit:0,mode:"add",value:1},
    {clock,digit:0,mode:"xor",value:3},
    {clock,digit:2,mode:"set",value:12},
    {clock,digit:2,mode:"set",value:5,publish:true}
  ];
  const guarded=F.compile({size:3,wires,reads:[{clock,digit:0}]});
  const r=guarded.run(input,0,1000,[{digit:1,value:15,at:1},{digit:2,value:14,at:2}]);
  assert.deepEqual(r.observed,[6,3,5]);
  assert.deepEqual(r.ram,[6,15,5]);
  assert.deepEqual(r.reads,[{id:0,digit:0,value:3}]);
  assert.deepEqual(r.hits,[1,5]);
  assert.equal(r.at,1n);
  assert.equal(r.work.edits,1);
  assert.deepEqual(r.counts,Array(6).fill(1n));
  assert.equal(guarded.run(input,20,20).status,"deadline");
  const capped=F.compile({size:3,wires:wires.map(row=>({...row,publish:false})),limit:2});
  assert.throws(()=>capped.run(input,0,1),F.Refusal);
  assert.deepEqual(input,[3,6,8]);
  const privatePlan=F.compile({size:2,wires:[w,{clock,digit:0,mode:"xor",value:8}],limit:0});
  const giant=2n**1024n+1n;
  assert.deepEqual(privatePlan.run([0,0],0,giant).ram,[13,0]);
  const idle=F.gate(clock,[0,0,0]);
  assert.equal(F.compose(idle,F.gate(clock,[1,0])).select(99),null);
  assert.equal(F.compile({size:1,wires:[{...w,publish:true,clock:idle}]}).run([0],0,giant).status,"deadline");
  const sparse=F.divider((1n<<100n)+3n);
  const local=F.compile({size:3,wires:[w,{...w,digit:1},{clock:sparse,digit:1,mode:"add",source:2}]});
  const end=sparse.select(8)+1n;
  const result=local.run([0,0,1],0,end,[{at:1n,digit:2,value:2}]);
  assert.deepEqual(result.work.windows,[1,9,0]);
  assert.equal(result.ram[1],Number(end*5n%16n));
  assert.equal(result.work.dynamic,8);
  assert.equal(result.work.materializations,10);
  return {ordered:r.work.orderedEvents,isolation:result.work.windows};
}
module.exports={campaign};
if(require.main===module){
  const report={clocks:clocks(),nibble:nibble(),controls:controls(),boardTicks:board(generator(2929120),true),boardWide:boardControls(),development:campaign(911107,64)};
  console.log(JSON.stringify(report));
}
