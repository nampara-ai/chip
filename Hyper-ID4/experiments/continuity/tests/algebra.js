"use strict";
const assert=require("node:assert/strict");
const {create}=require("../web/diagram.js");
const {analyze}=require("../web/factor.js");
const dispatch=require("../../dispatch/web/compiler.js");
const continuity=require("../web/continuity.js");
const options={split:false,erase:false,symmetry:true,complete:true};
function shifts(rows){
  const shifts=new Map();
  for(let v=0;v<rows.length;v++){
    const image=rows[0].y^rows[v].y;
    if(rows.every(({y,h,c,t},x)=>{
      const a=rows[x^v];
      return (y^a.y)===image&&a.h===h&&a.c===c&&a.t===t;
    }))shifts.set(v,image);
  }
  for(;;){
    const drop=[...shifts].filter(([v,image])=>!shifts.has(image));
    if(!drop.length)return shifts;
    for(const [v] of drop)shifts.delete(v);
  }
}
function span(basis){
  const entries=new Map([[0,0]]);
  for(const {mask,image} of basis)for(const [v,y] of [...entries]){
    const next=v^Number(mask);
    assert(!entries.has(next));
    entries.set(next,y^Number(image));
  }
  return entries;
}
function tables(stats){
  function verify(n,rule){
    const rows=Array.from({length:1<<n},(_,i)=>rule(i)),d=create();
    function root(f,i=0,x=0){
      return i===n?d.leaf(f(rows[x])):d.node(i,root(f,i+1,x),root(f,i+1,x|(1<<i)));
    }
    const next=d.inputs.slice();
    for(let i=0;i<n;i++)next[i]=root(r=>(r.y>>i)&1);
    const trace={d,next,rewards:[root(r=>r.t),root(r=>r.c)],hit:root(r=>r.h)};
    const model=analyze(trace,options);
    const all=shifts(rows),expected=new Map();
    for(const [v,w] of all)if(!(BigInt(v)&model.passive))expected.set(v,w);
    const basis=model.components.flatMap(g=>g.basis);
    assert(model.components.every(g=>g.complete));
    const got=span(basis);
    assert.deepEqual(got,expected);
    stats.tables++;
    stats.masks+=rows.length;
    stats.retained+=got.size;
  }
  for(let p=0;p<256;p++){
    const f=x=>(p>>x)&1;
    verify(3,x=>({y:((x<<1)&7)|f(x),t:1,h:0,c:0}));
    verify(3,x=>({y:x^7,t:1+f(x),h:0,c:0}));
    verify(3,x=>({y:x^7,t:1,h:f(x),c:0}));
    verify(3,x=>({y:(x+1)&7,t:1,h:0,c:f(x)}));
  }
  let seed=119;
  function rng(n){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return (seed>>>8)%n;
  }
  for(let k=0;k<80;k++){
    const n=4+rng(4),m=1<<n;
    const rows=Array.from({length:m},()=>({y:rng(m),t:1+rng(256),h:rng(2),c:rng(256)}));
    const v=1+2*rng(m/2),map=Array.from({length:n},()=>rng(m));
    const linear=x=>map.reduce((y,col,i)=>(x>>i)&1?y^col:y,0);
    verify(n,x=>rows[x]);
    verify(n,x=>({...rows[x&1?x^v:x],y:rows[x&1?x^v:x].y^(x&1?v:0)}));
    verify(n,x=>({y:linear(x)^v,t:1,h:0,c:0}));
    verify(n,x=>({y:linear(x)^v,t:2+(x&1),h:0,c:0}));
  }
  verify(6,x=>({y:((x&7)<<3)|(x>>3),t:1+((x^(x>>1))&27),h:0,c:0}));
}
function cap(stats){
  const d=create();
  let seed=33;
  function diagram(i){
    if(i===13){
      seed=Math.imul(seed,1664525)+1013904223;
      return d.leaf((seed>>>21)&15);
    }
    return d.node(i,diagram(i+1),diagram(i+1));
  }
  const trace={d,next:d.inputs.slice(),rewards:[1,diagram(0)],hit:0};
  assert.throws(()=>analyze(trace,options),e=>e instanceof continuity.Refusal&&e.message==="affine translation budget");
  const auto=analyze(trace,{...options,complete:undefined});
  const pairs=analyze(trace,{...options,complete:false});
  assert.equal(auto.components.length,1);
  assert.equal(auto.components[0].complete,false);
  assert.deepEqual(auto.components[0].basis,pairs.components[0].basis);
  stats.capped++;
}
function state(x){
  const ram=Array(16).fill(0);
  for(let i=0;i<3;i++)ram[i]=(x>>(4*i))&15;
  return [{ram,regs:16,flags:0,pc:0}];
}
function wire(bit){
  return {source:0,target:0,field:"ram",index:0,digit:5,mode:"add",scale:0,bias:0,trigger:1n<<BigInt(bit)};
}
function check(a,b){
  for(const key of ["states","counts","elapsed","hits"])assert.deepEqual(a[key],b[key]);
}
function coupled(stats){
  const bytes=[176,17,192,172,177,17,242,249,193,83,195,178,17,194,242,248,83,196,144,172,17,0,0,248];
  const watches=[3,4].map(i=>({op:[255,192+i],ram:[[i,8,8]]}));
  const devices=[{rom:bytes,watches,publish:0n}],wires=[wire(0),wire(1)];
  const dense=dispatch.compile(devices,wires,"dense");
  const p=continuity.compile(devices,wires,"prism",{limit:8});
  const q=continuity.compile(devices,wires,"prism",{complete:false});
  const s=state(0),cert=p.certificate(s);
  assert.equal(cert.rank,1);
  assert.equal(cert.components[0].complete,true);
  assert.deepEqual(span(cert.components[0].basis),new Map([[0,0],[0x888,0x888]]));
  assert.equal(q.certificate(s).rank,0);
  assert.equal(q.measure(s,20).work.rows,16);
  assert.equal(p.measure(s,20).work.rows,8);
  for(let x=0;x<4096;x++){
    const a=state(x),b=state(x^0x888),base=dense.run(a,24),other=dense.run(b,24);
    for(let j=0;j<3;j++)other.states[0].ram[j]^=8;
    check(base,other);
    const t=24*(1+(x%29))+(x%24);
    check(p.run(a,t),dense.run(a,t));
    stats.coupled++;
  }
  const negative=structuredClone(devices);
  negative[0].watches.push({op:[255,192],ram:[[0,8,8]]});
  const r=continuity.compile(negative,[...wires,wire(2)],"prism",{complete:true});
  assert.equal(r.certificate(s).rank,0);
}
function chains(stats){
  for(let n=3;n<=16;n++){
    const ops=[176,17,192,172],watches=[];
    for(let j=1;j<n;j++){
      ops.push(176+j,17,192+j,83);
      const i=ops.length-1;
      watches.push({pc:[255,8*Math.floor(i/6)+i%6+1],regs:[8,8]});
    }
    ops.push(144,172,17);
    const size=8*Math.ceil(ops.length/6);
    const rom=Array.from({length:size},(_,i)=>{
      const r=i>>3,j=i%8;
      return j<6?ops[6*r+j]||0:j===6?(i===size-2?0:242):r?248:249;
    });
    const wires=watches.map((_,i)=>wire(i)),devices=[{rom,watches,publish:0n}];
    const s=state(0);
    s[0].ram=s[0].ram.map((_,i)=>(7*i+n)&15);
    const p=continuity.compile(devices,wires,"prism",{limit:8}),dense=dispatch.compile(devices,wires,"dense");
    const cert=p.certificate(s),mask=BigInt("0x"+"8".repeat(n));
    assert.equal(cert.rank,1);
    const [row]=cert.components[0].basis;
    assert.equal(row.mask,mask);
    assert.equal(row.image,mask);
    const tick=55*size+Math.floor(size/2);
    const result=p.run(s,tick);
    check(result,dense.run(s,tick));
    assert.equal(result.work.rows,8);
    stats.chains++;
  }
}
function shared(stats){
  const devices=[{rom:[176,128,192,253],watches:[{op:[255,176],ram:[[0,1,1]]}],publish:0n}];
  const wires=[wire(0)],dense=dispatch.compile(devices,wires,"dense");
  const p=continuity.compile(devices,wires,"prism",{slots:10});
  const built=[];
  for(const n of [8,9,8,3,4,8]){
    const q=p.measure(state(n),100);
    check(q,dense.run(state(n),400));
    built.push(q.work.built);
  }
  assert.deepEqual(built,[5,5,0,3,0,0]);
  for(const slots of [5,7,10,13,19,31]){
    const plan=continuity.compile(devices,wires,"prism",{slots});
    const residents=new Map(),born=new Map();
    for(let j=0;j<160;j++){
      const x=(j*7+(j>>3))&15;
      let found=false;
      for(const path of residents.values())if(path.has(x))found=true;
      const t=j+1;
      const q=plan.run(state(x),t);
      check(q,dense.run(state(x),t));
      assert.equal(q.work.built===0,found);
      if(found){
        for(const [k,path] of [...residents].sort(([a],[b])=>born.get(a)-born.get(b)))if(path.has(x)){
          residents.delete(k);residents.set(k,path);break;
        }
      }else{
        const path=new Set([0]);
        for(let v=x;v;v>>=1)path.add(v);
        assert.equal(q.work.built,path.size);
        while([...residents.values()].reduce((n,r)=>n+r.size,path.size)>slots)residents.delete(residents.keys().next().value);
        residents.set(x,path);born.set(x,j);
      }
      stats.cache++;
    }
  }
}
function main(){
  const stats={tables:0,masks:0,retained:0,capped:0,coupled:0,chains:0,cache:0};
  tables(stats);cap(stats);coupled(stats);chains(stats);shared(stats);
  console.log(JSON.stringify(stats));
}
main();
