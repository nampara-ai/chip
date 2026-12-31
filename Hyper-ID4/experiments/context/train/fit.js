"use strict";
const fs=require("node:fs"),os=require("node:os"),assert=require("node:assert/strict");
const {compile}=require("../web/context.js"),{features}=require("../web/policy.js");
const {same}=require("../../weighted/tests/deep.js");
function example(width,k,group=0){
  const rom=Array(256).fill(0),wires=[],watches=[],pc=(width*19+k*7)&255;
  const regs=256+16*k+6+(group?8192:0);
  const start={pc,regs,flags:3,ram:Array.from({length:16},(_,j)=>(j*3+k)&15)};
  const digit=i=>(i*5+width)&15;
  for(let i=0;i<width;i++){
    const d=digit(i),last=i===width-1,carry=!!group||(!i&&k!==1);
    const code=[176+d,carry?17:18,192+d,group?7:8,last?0:carry?227:211,i?248:251,0,0];
    code.forEach((op,j)=>rom[(pc+8*i+j)&255]=op);
    const active=group?(i+1)%group===0:last;
    watches.push({op:[255,192+d]});
    wires.push({source:0,target:0,trigger:1n<<BigInt(i),mode:"add",field:"reg",index:0,
      digit:active?digit(group?i+1-group:0):d,scale:active?3:0,bias:0});
  }
  return {devices:[{rom,publish:0n,watches}],start,wires};
}
function grid(){
  const specs=[];
  for(const d of [4,7,10,13,16])for(const k of [1,3,7,11,15])specs.push([d,k]);
  for(const n of [2,3])for(let d=2*n;d<=16;d+=n)specs.push([d,5,n]);
  return specs;
}
function sample(spec){
  const {devices,wires,start}=example(...spec),s=[start];
  const a=compile(devices,wires,"compiled"),b=compile(devices,wires,"dense");
  const now=()=>process.hrtime.bigint(),t=now(),q=a.run(s,32768),u=now();
  const warm=[];
  for(let k=0;k<16;k++)warm.push(a.run(s,32768));
  const v=now(),r=b.run(s,32768),w=now(),p=b.measure(s,256),x=now();
  same(q,r);
  for(const o of warm)same(o,r);
  same(a.measure(s,256),p);
  assert.equal(r.elapsed,32768);
  assert.equal(p.work.rounds,256);
  return [Number(u-t),Number(v-u),Number(w-v),Number(x-w),q.work.method??q.work.mode];
}
function collect(){
  const specs=grid(),rows=specs.map(()=>[]);
  for(let rep=0;rep<8;rep++)for(let i=0;i<specs.length;i++){
    const j=(i*13+rep*5)%specs.length;
    rows[j].push(sample(specs[j]));
  }
  const cpu=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m)[1];
  return {specs,rows,cpu,model:os.cpus()[0].model,node:process.version};
}
function prices(ledger){
  assert.deepEqual(ledger.specs,grid());
  assert.equal(ledger.rows.length,grid().length);
  const result=ledger.rows.map((trials,j)=>{
    assert.equal(trials.length,8);
    for(const row of trials)assert(row.length===5&&row.slice(0,4).every(v=>Number.isSafeInteger(v)&&v>0));
    const {devices,wires,start}=example(...ledger.specs[j]);
    const x=features({bytes:devices[0].rom,mask:255,wires},start);
    const median=i=>trials.slice(1).map(r=>r[i]).sort((a,b)=>a-b)[3];
    const unit=median(2)/32768,warm=median(1)/16;
    const cost=[median(0)-warm,warm,median(3)/256].map(v=>Math.max(1,Math.ceil(v/unit)));
    return [x,...cost];
  });
  return '"use strict";\nconst Prices='+JSON.stringify(result,null,0)+';\nif(typeof module!=="undefined")module.exports=Prices;\n';
}
if(require.main===module){
  if(process.argv[2]==="collect")console.log(JSON.stringify(collect(),null,1));
  else process.stdout.write(prices(JSON.parse(fs.readFileSync(__dirname+"/ledger.json"))));
}
module.exports={example,grid,prices};
