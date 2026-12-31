"use strict";
const assert=require("node:assert/strict");
const {compile,Refusal}=require("../web/quotient.js");
const {same}=require("../../weighted/tests/deep.js");
const direct=require("../../dispatch/web/compiler.js");
function circuit(k){
  const watches=[{op:[255,195]},{op:[255,195],ram:[[0,5,1]]},{op:[255,179]}];
  const rom=Array(256).fill(0);
  for(let i=0;i<4;i++){
    const ops=[176+i,17,192+i,i===3?0:213+16,i?248:252,0,0,0];
    ops.forEach((op,j)=>rom[8*i+j]=op);
  }
  const s={pc:0,regs:16*k+10,flags:13,ram:Array(16).fill(0)};
  const wires=[];
  function add(trigger,digit,mode,index,scale,bias){
    wires.push({source:0,target:0,trigger,mode,index,scale,bias,digit,field:"ram"});
  }
  add(4n,0,"add",0,2,3);
  add(1n,0,"xor",0,7,6);
  add(1n,0,"add",3,3,1);
  add(2n,2,"set",1,5,5);
  add(1n,1,"set",2,11,6);
  add(1n,1,"set",1,5,-4);
  add(1n,2,"xor",2,7,3);
  return {devices:[{rom,publish:0n,watches}],wires,s};
}
function choose(d,ram){
  let id=d.roots[ram[3]];
  while(id<0){
    const node=d.decisions[-id-1];
    id=node.children[ram[node.test]];
    assert.notEqual(id,null);
  }
  return id;
}
function verify(q,k){
  const {devices,wires,s}=circuit(k);
  const p=q.compile(devices,wires,"quotient"),r=direct.compile(devices,wires,"dense");
  const proof=p.diagram([s]),d=proof.actions[3],seen=new Set();
  assert.equal(proof.peak,BigInt(k)**3n);
  const values=Array.from({length:k},(_,i)=>i);
  let checks=0;
  for(const a of values)for(const b of values)for(const c of values)for(let h=0;h<16;h++){
    const ram=s.ram.slice();
    ram.splice(0,4,a,b,c,h);
    const input={...s,ram,pc:24,flags:a^b^c};
    const id=choose(d,ram);
    const row=d.leaves[id];
    const v=r.run([input],row.cost),out=ram.slice();
    for(const [i,m] of row.maps)out[i]=Array.isArray(m)?m[out[i]]:m;
    out[3]=row.next;
    const t=v.states[0];
    assert.deepEqual(out,t.ram);
    assert.deepEqual(row.counts,v.counts);
    assert.equal(t.pc,0);
    assert.equal(t.regs,16*k+row.reg);
    assert.equal(t.flags,(input.flags&row.keep)|row.flags);
    seen.add(id);checks++;
  }
  assert.equal(seen.size,d.leaves.length);
  for(const pc of [24,26,27,28,20]){
    const before=structuredClone(s);
    before.ram.fill(15);
    const started=direct.compile(devices,wires,"dense");
    let t=0,st=before;
    while(st.pc!==pc&&t<32){st=started.run([st],1).states[0];t++}
    assert.equal(st.pc,pc);
    same(p.run([before],t),started.run([before],t));
  }
  return {checks,rows:proof.rows,classes:proof.classes,terminal:d.leaves.length};
}
if(require.main===module){
  const stats=[5,15].map(k=>verify({compile},k));
  const b=circuit(15);
  b.wires.push(...[0,1,2].map(index=>({...b.wires[1],digit:3,index,scale:1})));
  assert.throws(()=>compile(b.devices,b.wires,"quotient").certificate([b.s]),
    e=>e instanceof Refusal&&["proof row budget","decision budget"].includes(e.message));
  const d=direct.compile(b.devices,b.wires,"dense");
  same(compile(b.devices,b.wires,"compiled").run([b.s],1000),d.run([b.s],1000));
  console.log(JSON.stringify(stats));
}
module.exports={circuit,choose};
