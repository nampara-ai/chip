"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/quotient.js");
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
const edge=id=>id===null?0:id<0?id:id+1;
const totals={images:data.images,digest:data.digest,profiles:0,classes:0,expanded:0,windows:0,wide:0};
line(data.boards.length);
for(const {board:{devices,wires},states} of data.boards){
  const d=devices[0];
  d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const method="quotient";
  const p=compile(devices,wires,method);
  line(d.watches.length,wires.length,d.publish,states.length,...d.rom);
  for(const t of d.watches)line(...["op","pc","regs","flags"].flatMap(k=>t[k]??[0,0]),t.ram?.length??0,...(t.ram??[]).flat());
  for(const w of wires){
    assert.equal(w.source,0);
    assert.equal(w.target,0);
    line(w.trigger,["set","xor","add"].indexOf(w.mode),w.digit,["ram","reg","pc","flags"].indexOf(w.field),w.index,w.scale,w.bias);
  }
  for(const s of states){
    const cert=p.diagram([s]);
    totals.profiles++;

    const queries=[];
    function probe(left,right,limit){
      assert.equal(right.work.method,method);
      if(left)assert.equal(left.hits[0],0n);
      const a=left?left.states[0]:s,b=right.states[0];
      const delta=(v,u)=>BigInt(v)-BigInt(u??0);
      const counts=right.counts.map((n,j)=>delta(n,left?.counts[j]));
      const stats=[left?.work.partial??0,delta(right.work.rounds,left?.work.rounds),right.work.partial];
      queries.push([a.pc,a.regs,a.flags,hex(a.ram),limit,delta(right.elapsed,left?.elapsed),right.hits[0],
        b.pc,b.regs,b.flags,hex(b.ram),...stats,...counts]);
      if(left?.elapsed>BigInt(Number.MAX_SAFE_INTEGER))totals.wide++;
    }
    for(const n of [0,1,7,32,127,2049,65537])probe(null,p.run([s],n),n);
    {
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
    line(s.regs&65520,cert.stages.length,s.pc,queries.length);
    for(const q of queries)line(...q);
    totals.windows+=queries.length;
    for(const [i,st] of cert.stages.entries()){
      const a=cert.actions[i];
      assert.equal(st.classes,a.leaves.length);
      assert.equal(st.domains.length,16);
      assert.equal(a.roots.length,16);
      totals.classes+=a.leaves.length;
      totals.expanded+=16*Number(st.product);
      line(st.pc,st.digit,st.product,a.leaves.length,a.decisions.length,...st.domains,...a.roots.map(edge));
      for(const node of a.decisions)line(node.test,...node.children.map(edge));
      for(const r of a.leaves){
        const maps=[];
        for(const [index,map] of r.maps){
          const variable=Array.isArray(map);
          maps.push(index,Number(variable),hex(variable?map:Array(16).fill(map)));
        }
        line(r.cost,r.exit,r.reg,r.flags,r.keep,Number(r.hit),Number(r.more),r.next,r.delta,
          ...r.counts,r.maps.length,...maps);
      }
    }
  }
}
flush();
console.error(JSON.stringify(totals));
