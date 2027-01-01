"use strict";
const assert=require("node:assert/strict");
const {machine,fromFoundry,guest}=require("../web/machine.js");
const {build}=require("../../foundry/web/language.js");
const {compile}=require("../../dispatch/web/compiler.js");
const array=(n,f)=>Array.from({length:n},(_,i)=>f(i));
let seed=13579;
function random(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed*n/2**32);
}
const huge=(1n<<4095n)+73123n;
function rank(m,s,k){
  const t=m.select(s,k);
  if(t===null)assert(m.count(s,huge*1000000000000n)<k);
  else{
    assert(t>=1n);
    assert.equal(m.count(s,t-1n),k-1n);
    assert.equal(m.count(s,t),k);
  }
}
function trial(spec){
  const m=machine(spec);
  for(const [q,r] of spec.rows.entries()){
    const s={q,age:random(r.delay),x:array(spec.width,()=>random(16)),rounds:huge,pulses:4n};
    const copy=structuredClone(s);
    for(const t of [0n,1n,BigInt(r.delay-s.age),BigInt(random(1500))]){
      const y=m.advance(s,t),z=m.direct(s,t);
      assert.deepEqual(y,z);
      assert.notEqual(y.x,s.x);
      assert.notEqual(z.x,s.x);
      assert.equal(y.pulses-s.pulses,m.count(s,t));
      if(y.pulses>s.pulses)rank(m,s,y.pulses-s.pulses);
    }
    rank(m,s,1n);rank(m,s,huge);
    const t=BigInt(random(200));
    assert.deepEqual(m.advance(m.advance(s,t),huge),m.advance(s,t+huge));
    assert.deepEqual(s,copy);
  }
}
function graphs(){
  for(let width=0;width<=16;width++){
    const n=1+random(23);
    trial({kind:"machine",width,rows:array(n,()=>({
      next:random(n),delay:1+random(15),emit:!!random(2),
      matrix:array(width,()=>array(width+1,()=>random(16)))
    }))});
  }
  for(const back of [0,120,255]){
    const spec={kind:"machine",width:0,rows:array(256,i=>({
      next:i===255?back:i+1,delay:1+i%3,emit:i===0||i===154||i===254,matrix:[]
    }))};
    trial(spec);
    if(back===255){
      const m=machine(spec);
      assert.equal(m.select(m.initial(),3n),510n);
      assert.equal(m.select(m.initial(),4n),null);
    }
  }
  const n=1000000000;
  const m=machine({kind:"machine",width:0,
    rows:array(256,i=>({next:(i+1)%256,delay:n,emit:i===255,matrix:[]}))});
  const t=huge*256n*BigInt(n);
  assert.equal(m.select(m.initial(),huge),t);
  assert.deepEqual(m.advance(m.initial(),t-1n),
    {q:255,x:[],age:n-1,pulses:huge-1n,rounds:huge*256n-1n});
}
function power(){
  for(const width of [1,4,16]){
    const matrix=array(width,()=>array(width+1,()=>random(16)));
    const m=machine({kind:"machine",width,rows:[{next:0,emit:true,delay:1,matrix}]});
    let v=m.initial().x.concat(1),a=matrix.concat([v]);
    const apply=x=>a.map(row=>row.reduce((sum,y,j)=>sum+y*x[j],0)%16);
    const t=(1n<<512n)+3456789n;
    for(let b=t;b;b>>=1n){
      if(b&1n)v=apply(v);
      a=a.map(row=>row.map((_,j)=>row.reduce((sum,y,i)=>sum+y*a[i][j],0)%16));
    }
    assert.deepEqual(m.advance(m.initial(),t).x,v.slice(0,width));
  }
  const r={next:0,delay:1,emit:false,matrix:[[2,1,0],[0,1,1]]};
  trial({kind:"machine",width:2,rows:[r]});
}
function inputs(){
  const row={next:0,delay:2,emit:true,matrix:[[3,7]]};
  const spec={kind:"machine",width:1,rows:[row]};
  const m=machine(spec),s=m.initial();
  for(const x of [null,{},[],{...spec,kind:"cell"},{...spec,rows:Array(1)},{...spec,width:17},
    {...spec,rows:[]},{...spec,rows:Array(257).fill(row)},{...spec,other:true}])assert.throws(()=>machine(x));
  for(const patch of [{next:1},{next:0.5},{delay:0},{delay:1e9+1},{emit:1},{matrix:[]},
    {matrix:[[0,-1]]},{matrix:[[1,16]]},{matrix:[Array(2)]},{matrix:[[1]]},{extra:1}]){
    assert.throws(()=>machine({...spec,rows:[{...row,...patch}]}));
  }
  for(const patch of [{age:2},{age:-1},{q:1},{x:[16]},{x:[]},{x:Array(1)},
    {rounds:-1n},{pulses:1n},{pulses:0},{age:0n},{extra:true}]){
    const bad={...s,...patch};
    assert.throws(()=>m.validate(bad));
    for(const f of [m.advance,m.count,m.direct,m.select])assert.throws(()=>f(bad,1n));
  }
  for(const f of [m.advance,m.count,m.direct,m.select])for(const t of [-1n,1,"0",null])assert.throws(()=>f(s,t));
  assert.throws(()=>m.select(s,0n));
  row.delay=1;row.matrix[0][1]=5;row.emit=false;
  assert.deepEqual(m.advance(s,2n),{...s,x:[7],rounds:1n,pulses:1n});
}
function foundry(){
  for(const source of [
    {controls:[9],body:[["bias",9,1],["below",9,6,["bias",2,7]],["shl",1]]},
    {controls:[12,3],entry:249,body:[["xor",12,3],["bias",12,1],["add",3,12],
      ["below",12,7,["add",0,1]],["unless",3,9,["sub",1,0]],["shl",4],["not",6]]}
  ]){
    const a=build(source),spec=fromFoundry(a),m=machine(spec);
    const dense=compile(a.devices,a.wires,"dense");
    function unpack({q,x}){
      const g=structuredClone(a.start[0]);
      let j=0;
      g.ram=g.ram.map((_,i)=>{
        const k=source.controls.indexOf(i);
        return k<0?x[j++]:(q>>(4*k))&15;
      });
      return g;
    }
    assert.deepEqual(guest(a,m.initial()),a.start[0]);
    for(const [q,r] of spec.rows.entries()){
      const s={...m.initial(),q,x:array(spec.width,()=>random(16))};
      const t=BigInt(r.delay),y=m.advance(s,t);
      assert.equal(m.select(s,1n),t);
      assert.equal(m.count(s,t-1n),0n);
      assert.equal(y.pulses,1n);
      assert.deepEqual(unpack(y),dense.run([unpack(s)],r.delay).states[0]);
      if(q===0||q===spec.rows.length-1)for(const dt of [1,r.delay-1,r.delay,419]){
        assert.deepEqual(guest(a,m.advance(s,BigInt(dt))),dense.run([unpack(s)],dt).states[0]);
      }
    }
    for(const mutate of [
      b=>b.devices[0].rom[0]^=1,
      b=>b.proof.binding.rom[b.start[0].pc]=b.devices[0].rom[b.start[0].pc]=240,
      b=>b.proof.rows[0].cost++,b=>b.proof.rows[1].matrix[0][0]^=1,
      b=>b.proof.guard.flags^=1,b=>b.start[0].regs^=1,b=>b.start[0].ram[7]=1,
      b=>b.start[0].pc^=1,b=>b.wires.push({}),b=>b.devices[0].watches.push({})
    ]){
      const b=structuredClone(a);
      mutate(b);
      assert.throws(()=>fromFoundry(b));
    }
    assert.throws(()=>guest(a,{...m.initial(),age:spec.rows[0].delay}));
  }
  const pub=build({controls:[0],body:[]},{watches:[{}],publish:1n});
  assert.throws(()=>fromFoundry(pub));
}
inputs();graphs();power();foundry();
console.log("Mosaic machine and Foundry checks passed");
