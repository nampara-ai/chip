"use strict";
const {createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/prism.js");
const {same}=require("../../weighted/tests/deep.js");
const direct=require("../../dispatch/web/compiler.js");
const seed=process.argv[2];
assert.match(seed,/^[0-9a-f]{64}$/);
const hash=s=>createHash("sha256").update(s).digest();
const summary={seed,programs:0,complete:0,refused:{},admitted:0,answers:0,public:0,zero:0,
  erased:0,split:0,translated:0,rows:0,controls:0,records:[]};
const seen=new Set();
function test(id){
  let data,byte=32,ctr=0;
  function random(n){
    if(byte>=32){data=hash("scramble "+seed+" "+id+" "+ctr++);byte=0}
    return data[byte++]%n;
  }
  function sample(list){return list[random(list.length)]}
  const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const digits=arr(16,i=>i);
  const [a,b,c]=arr(3,()=>digits.splice(random(digits.length),1)[0]);
  const rom=arr(256,()=>random(256)),pc=random(256),size=5+random(4);
  const bytes=arr(size,j=>{
    if(j===size-1)return 256-j;
    const kind=sample([0,1,2,3,4,5,6,7,8,9,10,11,11,12,12,13,14,15]);
    if(kind>=13&&size-j>2)return kind*16+2+random(size-j-2);
    if(kind>=11)return sample([176,192])+sample([a,b,c]);
    return 16*kind+random(kind===9?16:4);
  });
  if(id>=128){
    bytes[0]=144+random(16);
    bytes[1]=id%2?240:164;
    for(let j=2;j<size-1;j++)bytes[j]=0;
  }
  bytes.forEach((op,i)=>rom[(pc+i)&255]=op);
  const digest=hash(Buffer.from(rom)).toString("hex");
  assert(!seen.has(digest));seen.add(digest);
  const watches=[{pc:[255,(pc+1)&255]},{op:[240,sample(bytes)]},
    {flags:[1<<random(4),random(16)],ram:[[a,random(16),random(16)]]},
    {regs:[random(256),random(256)]}];
  const devices=[{rom,watches,publish:id%3?0n:12n}];
  const wires=arr(3,i=>{
    const k=random(4);
    return {source:0,target:0,field:["ram","reg","flags","pc"][k],mode:["add","set","xor"][i],
      index:k?random([0,4,1,2][k]):sample([a,b,c]),digit:i?c:sample([a,b,c]),
      scale:random(256)-128,bias:random(256)-128,trigger:BigInt(1+random(15))};
  });
  const p=compile(devices,wires,"prism",{limit:128});
  const ref=direct.compile(devices,wires,"dense");
  const upper=id>=128?((bytes[0]+1)&15)<<4:random(256)<<8|random(16)<<4;
  let accepted=0,refusal=null;
  const output=createHash("sha256");
  for(let j=0;j<4;j++){
    const s=[{pc,regs:upper|random(16),flags:random(16),ram:arr(16,()=>random(16))}];
    let c;
    try{
      c=p.certificate(s);
      for(const t of [0,1,2,3,size-2,size-1,size,size+1,59,256,1027,5003]){
        const a=p.run(s,t);
        same(a,ref.run(s,t));assert.equal(a.work.mode,"prism");
        output.update(JSON.stringify([a.states,a.hits,a.counts,a.elapsed],(_,v)=>typeof v==="bigint"?String(v):v));
        summary.answers++;summary.zero+=Number(!t);summary.public+=Number(!!a.hits[0]);
        summary.rows+=a.work.built;
      }
      accepted++;
      summary.admitted++;
      summary.erased+=Number(c.erased.length>0);
      summary.split+=Number(c.components.length>1);
      summary.translated+=Number(c.rank>0);
    }catch(e){
      if(!(e instanceof Refusal))throw e;
      refusal=e.message;
      summary.refused[refusal]=(summary.refused[refusal]||0)+1;
    }
  }
  if(id>=128){
    assert.equal(accepted,0);
    assert.equal(refusal,id%2?"return exceeds 256 clocks":"unrestored parameters");
    summary.controls++;
  }else{
    summary.programs++;summary.complete+=Number(accepted===4);
  }
  summary.records.push([digest,accepted,refusal,output.digest("hex")]);
}
for(let id=0;id<160;id++)test(id);
console.log(JSON.stringify(summary));
