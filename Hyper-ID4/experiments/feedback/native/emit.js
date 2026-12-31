"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {compile}=require("../web/feedback.js");
const data=JSON.parse(fs.readFileSync(0,"utf8"));
function line(...fields){
  buffer+=fields.join(" ")+"\n";
  if(buffer.length>262144)flush();
}
let buffer="";
function flush(){
  const chunk=Buffer.from(buffer);
  for(let i=0;i<chunk.length;)i+=fs.writeSync(1,chunk,i);
  buffer="";
}
const hex=ram=>ram.map(v=>v.toString(16)).reverse().join("");
let profiles=0,rows=0,windows=0;
line(data.boards.length);
for(const {board:{devices,wires},family,states} of data.boards){
  const d=devices[0];
  d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const p=compile(devices,wires);
  line(d.watches.length,wires.length,d.publish,states.length,...d.rom);
  for(const t of d.watches)line(...["op","pc","regs","flags"].flatMap(k=>t[k]??[0,0]),t.ram?.length??0,...(t.ram??[]).flat());
  for(const w of wires)line(w.trigger,["set","xor","add"].indexOf(w.mode),w.digit,["ram","reg","pc","flags"].indexOf(w.field),w.index,w.scale,w.bias);
  for(const s of states){
    const positive=family!=="control";
    const cert=positive?p.certificate([s]):null;
    if(positive)assert(["groups","renewal"].includes(cert.method));
    const queries=[];
    function probe(a,q){
      queries.push([a.pc,a.regs,a.flags,hex(a.ram),q.span,q.elapsed,q.hits[0],q.states[0].pc,q.states[0].regs,q.states[0].flags,hex(q.states[0].ram),...q.counts]);
    }
    for(const n of [1,7,32,127,2049]){
      const response=p.run([s],n);
      probe(s,{...response,span:n});
    }
    if(positive){
      profiles++;
      if(d.publish){
        const right=p.runBig([s],1n<<384n);
        assert(right.hits[0]);
        for(const delta of [1,8,128,511]){
          const t=right.elapsed-BigInt(delta),left=p.runBig([s],t);
          assert(!left.hits[0]);
          probe(left.states[0],{span:delta+1,elapsed:delta,hits:right.hits,
            counts:right.counts.map((n,j)=>n-left.counts[j]),states:right.states});
        }
      }
      for(let i=0;i<24;i++){
        const t=(1n<<BigInt(5+i*13))+BigInt(32771*i*i);
        const left=p.runBig([s],t);
        if(left.hits[0])continue;
        const span=1+(i*237+13)%1024;
        const right=p.runBig([s],t+BigInt(span));
        probe(left.states[0],{span,hits:right.hits,elapsed:right.elapsed-t,
          counts:right.counts.map((n,j)=>n-left.counts[j]),states:right.states});
      }
    }
    line(s.regs&65520,cert?.stages.length??0,Number(cert?.method==="renewal"),queries.length);
    for(const q of queries)line(...q);
    windows+=queries.length;
    if(!cert)continue;
    assert.equal(cert.phase,255);
    for(const st of cert.stages){
      line(st.pc,st.digits.length,...st.digits);
      for(const r of st.rows){
        rows++;
        line(r.cost,r.exit,r.reg,r.flags,r.keep,Number(r.hit),Number(r.more),r.next,...r.counts,
          ...(r.out?[hex(r.out.map(v=>v<0?0:v))]:[]));
      }
    }
  }
}
flush();
console.error(JSON.stringify({images:data.images,digest:data.digest,profiles,rows,windows}));
