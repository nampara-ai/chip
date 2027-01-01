"use strict";
const assert=require("node:assert/strict");
const prism=require("../web/prism.js");
const {same}=require("../../weighted/tests/deep.js");
const dispatch=require("../../dispatch/web/compiler.js");
function chain(bytes){
  const n=Math.ceil(bytes.length/6),rom=[];
  for(let j=0;j<n;j++){
    for(let k=0;k<6;k++)rom.push(bytes[6*j+k]??0);
    rom.push(j===n-1?0:242,j?248:249);
  }
  return rom;
}
function rotate(n=16){
  const bytes=[176,172];
  for(let i=1;i<n;i++)bytes.push(176+i,191+i);
  bytes.push(163,96,191+n,144,172);
  if(n<16)bytes.push(191,17,207);
  return chain(bytes);
}
function shift(){
  const bytes=[];
  for(let i=15;i>0;i--)bytes.push(175+i,192+i);
  return chain(bytes.concat([144,17,192]));
}
function initial(){
  return {pc:0,regs:29,flags:11,ram:Array.from({length:16},(_,j)=>(j*11+5)&15)};
}
function wide(a,n){
  return {...a,counts:a.counts.map(BigInt),elapsed:n};
}
function run(api=prism){
  const {compile,Refusal}=api;
  let queries=0;
  function check(a,b){same(a,b);queries++}
  const big=(1n<<1024n)+589n;
  for(const [rom,turns,delay,rank] of [[rotate(),32,1,64],[shift(),1,16,0]]){
    const dev=[{rom,watches:[],publish:0n}],p=compile(dev,[],"prism");
    const scalar=dispatch.compile(dev,[],"dense");
    const base=[initial()],before=structuredClone(base),c=p.certificate(base);
    assert.equal(c.rank,rank);assert.equal(c.delay,delay);
    assert.equal(c.min,rom.length);assert.equal(c.max,c.min);
    c.components.length=0;
    assert.equal(p.certificate(base).components.length,rank?4:0);
    const direct=t=>scalar.run(base,t);
    for(let t=0;t<=(turns+delay+1)*c.min;t++)check(p.run(base,t),direct(t));
    for(let j=-1;j<64;j++){
      const s=structuredClone(base);
      if(j>=0)s[0].ram[j>>2]^=1<<(j%4);
      for(const t of [big,big+BigInt(j+2),big*BigInt(c.min)-1n]){
        const answer=p.runBig(s,t);
        const cut=delay*c.min+Number((t-BigInt(delay*c.min))%BigInt(turns*c.min));
        check(answer,wide(scalar.run(s,cut),t));
        assert.equal(answer.work.built,0);assert.equal(answer.work.suffix,delay);
      }
    }
    assert.equal(p.info().retained,rank?4:0);
    assert.deepEqual(base,before);
  }
  const s=[initial()];
  const mixed=[{rom:rotate(15),watches:[{op:[255,207],ram:[[15,3,0]]}],publish:0n}];
  const link=[{source:0,target:0,mode:"add",trigger:1n,field:"ram",index:0,scale:0,bias:0,digit:1}];
  const m=compile(mixed,link,"prism",{split:false});
  const ref=dispatch.compile(mixed,link,"dense");
  const size=mixed[0].rom.length;
  const first=m.measureBig(s,big);
  assert.deepEqual(first.work.periods,[8]);
  assert.equal(first.work.rank,61);
  for(let i=0n;i<32n;i++){
    const n=big+i,cut=Number(n%240n)+240;
    const r=wide(ref.run(s,cut*size),n*BigInt(size));
    r.counts[0]+=(n-BigInt(cut))/4n;
    check(m.measureBig(s,n),r);
  }
  const zero=Array(256).fill(0);
  const periodic=zero.map((_,i)=>[176,17,192,0][i%4]);
  const wrap=zero.slice();
  [176,17,192,253].forEach((b,j)=>wrap[(254+j)&255]=b);
  const cases=[
    [periodic,252],[wrap,254],[[176,17,210,254,192,251],0],
    [[176,17,192,177,17,193,250],0,[{op:[255,192],ram:[[0,3,1]]},{op:[255,193],ram:[[1,3,2]]}],3n],
    [[176,17,192,177,17,193,250],0,[{op:[255,193],ram:[[0,3,2],[1,3,13]]}],1n],
    [[0,144,17,192,252],0,[{op:[255,0],regs:[15,13]},{op:[255,17]}],1n]
  ];
  const wires=["add","set","xor"].map((mode,i)=>({source:0,target:0,mode,trigger:i===0?3n:1n,
    field:["reg","pc","flags"][i],index:i===2?0:1,scale:i+1,bias:3,digit:15}));
  for(const [rom,pc,watches=[],publish=0n] of cases){
    const d=[{rom,publish,watches}],w=watches.length===2?wires:[];
    const p=compile(d,w,"prism"),ref=dispatch.compile(d,w,"dense");
    const input=[{...initial(),pc}],c=p.certificate(input);
    if(rom[2]===210)assert(c.cyclic);
    for(let j=0;j<16;j++){
      input[0].ram[0]=j;
      for(const ticks of [0,1,2,3,4,5,6,7,8,9,10,11,12,15,31,32,47,96,255,257,1001]){
        check(p.run(input,ticks),ref.run(input,ticks));
        check(p.runBig(input,BigInt(ticks)),wide(ref.run(input,ticks),BigInt(ref.run(input,ticks).elapsed)));
      }
      if(publish){
        const r=ref.run(input,4096);
        if(r.hits[0])check(p.measureBig(input,big),wide(r,BigInt(r.elapsed)));
      }
    }
  }
  const dev=[{rom:periodic,watches:[],publish:0n}];
  const compiled=compile(dev,[],"compiled",{limit:1});
  const one=compile(dev,[],"prism",{limit:1});
  assert.throws(()=>one.run(s,99),Refusal);
  const r=compiled.run(s,99);
  assert.match(r.work.prismRefusal,/orbit budget/);
  check(r,dispatch.compile(dev,[],"dense").run(s,99));
  const plain=compile(dev,[],"auto");
  assert.equal(plain.run(s,1).work.mode,"dense");
  assert.throws(()=>plain.run(s,1.2),RangeError);
  assert.throws(()=>plain.runBig(s,1),RangeError);
  assert.throws(()=>plain.measureBig(s,-1n),RangeError);
  assert.throws(()=>plain.run([{...s[0],pc:256}],1),RangeError);
  assert.throws(()=>compile(dev,[],"prism",{erase:1}),TypeError);
  assert.throws(()=>compile(dev,[],"prism",{slots:0}),RangeError);
  for(const rom of [[0,240],[148,164,254]]){
    const q=compile([{...dev[0],rom}],[],"prism");
    assert.throws(()=>q.run(s,11),Refusal);
  }
  const banks=compile(dev,[],"prism"),original=dispatch.compile(dev,[],"dense");
  dev[0].rom.fill(0);
  for(const regs of [16,32,48,16]){
    const a=[{...s[0],regs}];
    check(banks.run(a,101),original.run(a,101));
  }
  assert.equal(banks.info().builds,4);assert.equal(banks.info().banks,2);
  return {queries};
}
if(require.main===module)console.log(JSON.stringify(run()));
module.exports={run,rotate,shift,initial};
