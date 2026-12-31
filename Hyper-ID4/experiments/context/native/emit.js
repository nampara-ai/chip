"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/context.js");
const data=JSON.parse(fs.readFileSync(0,"utf8"));
let buffer="";
function flush(){
  const chunk=Buffer.from(buffer);
  for(let i=0;i<chunk.length;)i+=fs.writeSync(1,chunk,i);
  buffer="";
}
function line(...fields){
  buffer+=fields.join(" ")+"\n";
  if(buffer.length>262144)flush();
}
const hex=ram=>ram.map(v=>v.toString(16)).reverse().join("");
function vector(ram,known){
  assert.equal(ram.length,16);
  return hex(ram.map((v,i)=>{
    if(!known.has(i))assert.equal(v,-1);
    else assert(Number.isInteger(v)&&0<=v&&v<16);
    return v<0?0:v;
  }));
}
const totals={images:data.images,digest:data.digest,profiles:0,context:0,rank:0,fallback:0,rows:0,windows:0,wide:0};
line(data.boards.length);
for(const {board:{devices,wires},method,states} of data.boards){
  const d=devices[0];
  d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const fallback=method==="fallback";
  const p=compile(devices,wires,fallback?"compiled":method);
  line(d.watches.length,wires.length,d.publish,states.length,...d.rom);
  for(const t of d.watches)line(...["op","pc","regs","flags"].flatMap(k=>t[k]??[0,0]),t.ram?.length??0,...(t.ram??[]).flat());
  for(const w of wires){
    assert.equal(w.source,0);
    assert.equal(w.target,0);
    line(w.trigger,["set","xor","add"].indexOf(w.mode),w.digit,["ram","reg","pc","flags"].indexOf(w.field),w.index,w.scale,w.bias);
  }
  for(const s of states){
    const cert=fallback?null:p.certificate([s]);
    totals.profiles++;
    totals[method]++;
    const queries=[];
    function probe(left,right,limit){
      if(fallback)assert.equal(right.work.selection.decision,"fallback");
      else assert.equal(right.work.method,method);
      if(left)assert.equal(left.hits[0],0n);
      const a=left?left.states[0]:s,b=right.states[0];
      const delta=(v,u)=>BigInt(v)-BigInt(u??0);
      const counts=right.counts.map((n,j)=>delta(n,left?.counts[j]));
      const stats=fallback?[0,0,0]:[left?.work.partial??0,delta(right.work.rounds,left?.work.rounds),right.work.partial];
      queries.push([a.pc,a.regs,a.flags,hex(a.ram),limit,delta(right.elapsed,left?.elapsed),right.hits[0],
        b.pc,b.regs,b.flags,hex(b.ram),...stats,...counts]);
      if(left?.elapsed>BigInt(Number.MAX_SAFE_INTEGER))totals.wide++;
    }
    for(const n of [0,1,7,32,127,2049,65537])probe(null,p.run([s],n),n);
    if(cert){
      assert.equal(cert.phase,255);
      assert.equal(cert.method,method);
      assert.equal(cert.entry,s.pc);
      assert.equal(cert.stages.length,16);
      const run=t=>p.runBig([s],t);
      const limit=run(1n<<1024n);
      if(limit.hits[0]){
        for(const width of [1n,8n,128n,511n,8192n]){
          if(limit.elapsed>=width)probe(run(limit.elapsed-width),limit,width+1n);
        }
      }
      for(let i=0;i<32;i++){
        const t=(1n<<BigInt(5+i*29))+BigInt(32771*i*i);
        const left=run(t);
        if(left.hits[0])break;
        const span=BigInt(1+(i*237+13)%1024);
        probe(left,run(t+span),span);
      }
      for(const n of [1n,137n,1n<<40n,1n<<63n,1n<<128n,10n**100n,1n<<768n]){
        const endpoint=p.measureBig([s],n);
        if(endpoint.hits[0])break;
        assert.equal(endpoint.work.method,method);
        const span=endpoint.elapsed<255n?endpoint.elapsed:255n;
        probe(run(endpoint.elapsed-span),endpoint,span);
        probe(endpoint,run(endpoint.elapsed+255n),255n);
      }
    }
    line(s.regs&65520,cert?.stages.length??0,s.pc,queries.length);
    for(const q of queries)line(...q);
    totals.windows+=queries.length;
    if(!cert)continue;
    const known=new Set();
    for(const st of cert.stages){
      assert.equal(st.digits.length,1);
      assert.equal(st.rows.length,16*st.contexts.length);
      line(st.pc,st.digits[0],st.contexts.length,...st.contexts.map(v=>vector(v,known)));
      known.add(st.digits[0]);
      for(const r of st.rows){
        totals.rows++;
        line(r.cost,r.exit,r.reg,r.flags,r.keep,Number(r.hit),Number(r.more),r.next,r.context+1,vector(r.out,known),...r.counts);
      }
    }
  }
}
flush();
console.error(JSON.stringify(totals));
