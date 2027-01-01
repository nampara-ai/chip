"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/steward.js");
const dispatch=require("../../dispatch/web/compiler.js");
const {example,reference}=require("../../context/tests/orbits.js");
const {answer}=require("../../confluence/tests/edits.js");
const {same}=require("../../weighted/tests/deep.js");
const {checkGraph}=require("./decisions.js");
const stats={random:0,scalar:0,returns:0,public:0,cuts:0,images:0,queries:0,hop:0,evictions:0,bypass:0,projected:0};
let seed=1324839;
function draw(n){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return Math.floor(n*seed/4294967296);
}
function scalar(){
  const fields=["ram","reg","flags","pc"],modes=["set","xor","add"];
  for(let k=0;k<384;k++){
    const s={pc:draw(256),flags:draw(16),regs:draw(65536),ram:Array.from({length:16},()=>draw(16))};
    const rom=Array.from({length:256},()=>draw(256));
    const watches=Array.from({length:64},(_,i)=>i===0?{}:i===63?
      {pc:[255,draw(256)]}:i%2?{op:[draw(256),draw(256)],flags:[draw(16),draw(256)]}:
      {regs:[draw(8),draw(8)],ram:[[i%16,draw(16),draw(16)]]});
    const devices=[{rom,watches,publish:k%4===0?((1n<<63n)|2n):0n}];
    const wires=Array.from({length:32},(_,j)=>({source:0,target:0,field:fields[j%4],index:draw([16,4,1,2][j%4]),
      digit:draw(4),scale:draw(256)-128,bias:draw(256)-128,trigger:(1n<<BigInt(draw(64)))|(j<12?1n:0n),
      mode:modes[j%3]}));
    const p=compile(devices,wires,"scalar"),ref=dispatch.compile(devices,wires,"dense");
    const current=structuredClone(s);
    for(const n of [0,1,2,3,4,5,17,61,257]){
      const a=p.run([s],n),b=ref.run([s],n);
      same(a,b);
      assert.equal(a.work.steps,b.elapsed);
      stats.scalar++;stats.public+=Number(!!a.hits[0]);
    }
    const r=p.measure([s],2),c=ref.run([s],r.elapsed);
    same(r,c);
    let state=s,rounds=0,part=0;
    for(let i=0;i<r.elapsed;i++){
      state=ref.run([state],1).states[0];
      if(state.pc===s.pc){part=0;rounds++}else part++;
    }
    assert.equal(r.work.rounds,rounds);
    assert.equal(r.work.partial,part);
    assert(rounds===2||r.hits[0]||(part===256&&r.work.cuts===1));
    stats.returns++;stats.cuts+=r.work.cuts;
    assert.deepEqual(current,s);
    stats.random++;
  }
}
function graphs(){
  for(let id=0;id<768;id++){
    const b=example(id),opts={roots:1+draw(9),slots:1+draw(47),adaptive:id%3!==1,
      project:id%4!==0,share:id%13!==0,interior:id%11!==0};
    const p=compile(b.devices,b.wires,"steward",opts);
    const inputs=Array.from({length:7},()=>structuredClone(b.state));
    const passive=p.certificate([b.state]).passive;
    for(let j=1;j<6;j++)inputs[j].ram[(id+3*(j-1))%16]^=1<<((id+j)%4);
    inputs[6].ram[passive[draw(passive.length)]]^=15;
    const refs=inputs.map(state=>reference({...b,state}));
    for(const i of [0,1,2,6,1,3,4,5,2,0,6]){
      const s=[inputs[i]],ref=refs[i];
      for(const t of [BigInt(draw(17)),(1n<<362n)+BigInt(id),BigInt(draw(257))]){
        const round=!!draw(2);
        const q=round?p.measureBig(s,t):p.runBig(s,t);
        const x=answer(ref,round,t);
        same(q,x);
        assert.equal(q.work.rounds,x.rounds);
        assert.equal(q.work.partial,x.partial);
        assert.equal(q.work.steps+q.work.folded,x.elapsed);
        const v=checkGraph(p);
        assert.equal(q.work.retained,v.retained);
        assert.equal(q.work.admission==="bypass",v.id===null);
        stats.queries++;stats.hop+=Number(q.work.hops>1);stats.evictions+=q.work.evicted;
        stats.bypass+=Number(q.work.admission==="bypass");stats.projected+=Number(q.work.projected);
      }
    }
    stats.images++;
  }
}
scalar();graphs();
for(const [k,v] of Object.entries(stats))assert(v>0,k);
console.log(JSON.stringify(stats));
