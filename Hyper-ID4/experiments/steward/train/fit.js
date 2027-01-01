"use strict";
const assert=require("node:assert/strict");
const os=require("node:os"),fs=require("node:fs");
const {example,grid}=require("../../context/train/fit.js");
const {features}=require("../../context/web/policy.js");
const {same}=require("../../weighted/tests/deep.js");
const parent=require("../../context/web/context.js");
function sample(spec){
  const {compile}=require("../web/steward.js");
  const {devices,wires,start}=example(...spec),s=[start];
  const p=compile(devices,wires,"steward"),d=compile(devices,wires,"scalar");
  const now=process.hrtime.bigint,hot=Array(16);
  const a=now(),q=p.measure(s,512),b=now();
  for(let j=0;j<hot.length;j++)hot[j]=p.measure(s,512);
  const c=now(),r=d.run(s,32768),e=now(),u=d.measure(s,4096),f=now();
  const check=parent.compile(devices,wires,"dense");
  const compare=(x,y)=>{
    same(x,y);
    assert.equal(x.work.rounds,y.work.rounds);
    assert.equal(x.work.partial,y.work.partial);
  };
  compare(q,check.measure(s,512));
  for(const x of hot)compare(x,q);
  compare(u,check.measure(s,4096));
  const ref=check.run(s,32768);
  same(r,ref);
  const z=check.measure(s,r.work.rounds);
  assert.equal(z.elapsed+r.work.partial,r.elapsed);
  assert(check.measure(s,r.work.rounds+1).elapsed>r.elapsed);
  return [b-a,c-b,e-c,f-e].map(Number);
}
function collect(){
  const specs=grid(),rows=specs.map(()=>[]);
  const cpu=fs.readFileSync("/proc/self/status","utf8").match(/Cpus_allowed_list:\s*(\d+)\s*$/m)[1];
  for(let j=0;j<8;j++)for(let i=0;i<specs.length;i++){
    const k=(i*13+j*5)%specs.length;
    rows[k].push(sample(specs[k]));
  }
  return {specs,rows,cpu,model:os.cpus()[0].model,node:process.version};
}
function fit(data){
  assert.deepEqual(data.specs,grid());
  assert.equal(data.rows.length,data.specs.length);
  const rows=data.rows.map((block,i)=>{
    assert.equal(block.length,8);
    for(const trial of block)assert(trial.length===4&&trial.every(x=>Number.isSafeInteger(x)&&x>0));
    const median=k=>block.slice(1).map(a=>a[k]).sort((a,b)=>a-b)[3];
    const rate=median(2)/32768,hot=median(1)/16;
    const {devices,wires,start}=example(...data.specs[i]);
    const v=features({bytes:devices[0].rom,wires,mask:255},start);
    return [v,...[median(0)-hot,hot,median(3)/4096].map(x=>Math.max(1,Math.ceil(x/rate)))];
  });
  return '"use strict";\nconst StewardPrices='+JSON.stringify(rows)+';\nif(typeof module!=="undefined")module.exports=StewardPrices;\n';
}
if(process.argv[2]==="sample")console.log(JSON.stringify(collect()));
else process.stdout.write(fit(JSON.parse(fs.readFileSync(process.argv[2]))));
