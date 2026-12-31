"use strict";
const {compile}=require("../web/weighted.js");
const {draw}=require("../tests/stream.js");
const {initial,oracle,same}=require("../tests/deep.js");
const fs=require("node:fs");
const assert=require("node:assert/strict");
const seed=fs.readFileSync(__dirname+"/../tests/SEED","utf8").trim();
const line=(...xs)=>process.stdout.write(xs.join(" ")+"\n");
function fields(s){
  const m=s.ram.reduceRight((v,d)=>v*16n+BigInt(d),0n);
  return [s.pc,s.regs,s.flags,m];
}
function image(device,start,n,checks){
  const {nodes,result,phase}=compile([device],[],"weighted").certificate([start],n);
  assert.equal(nodes.at(-1).rule.rounds,n);
  line(phase,nodes.length,checks.length,...fields(start));
  line(...device.rom);
  for(const {left,right,rule:r} of nodes){
    line(left,right,r.pc[0],r.delta[0],r.clocks,r.rounds,r.need.length,...r.need,r.put.length,...r.put);
  }
  for(const [input,t,s] of checks)line(...fields(input),t,...fields(s));
  return result;
}
const boards=draw(seed);
if(process.argv[2]==="deploy"){
  const {spec:a,value:v}=boards[Number(process.argv[3])];
  line(1);
  image({...a.devices[0],watches:[]},initial(a,v),2**40,[]);
  process.exitCode=0;
}else{
line(boards.length+256);
for(const {spec:a,value:v} of boards){
  const o=oracle(a,v),r=2n**40n,cap=o.cost(r);
  const times=[0,1,4,5,6,cap-1,cap];
  for(let i=0;i<40;i++){
    const x=o.cost(1n<<BigInt(i));
    times.push(x-1,x,x+1);
  }
  for(let i=0;i<128;i++)times.push(Number((v+BigInt(i)*11400714819323198485n)%BigInt(cap)));
  const checks=times.map(t=>[initial(a,v),t,o.byClock(t).states[0]]);
  for(let i=1n;i<=15n;i++){
    const other=v^(i<<60n),s=initial(a,other);
    checks.push([s,cap,oracle(a,other).at(r).states[0]]);
  }
  const result=image({...a.devices[0],watches:[]},initial(a,v),Number(r),checks);
  same(result,{...o.at(r),counts:[]});
}
for(let byte=0;byte<256;byte++){
  const s={pc:255,regs:(byte*391+40506)&65535,flags:byte&15,ram:Array.from({length:16},(_,i)=>(i*5+byte)&15)};
  image({rom:Array(256).fill(byte),watches:[],publish:0n},s,1,[[s,0,s]]);
}
}
