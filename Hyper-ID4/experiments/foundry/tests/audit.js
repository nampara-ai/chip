"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {spawnSync,execFileSync}=require("node:child_process");
const {sample}=require("../lab/discovery.js");
const {build}=require("../web/language.js");
const {verify}=require("../web/discovery.js");
const {pack,write}=require("../web/packet.js");
const {prepare}=require("../../confluence/web/stages.js");
const {create}=require("../../continuity/web/scalar.js");
const {reference}=require("./oracle.js");
const dir="../../build/foundry";
const input=[];
let count=0;
function encode(b,pos,x){
  x=BigInt(x);
  let n=0;
  do{
    b.writeUInt32LE(Number(x%4294967296n),pos+4+4*n++);
    x/=4294967296n;
  }while(x);
  b.writeUInt32LE(n,pos);
}
for(let i=0;i<=12;i++){
  const {source,ram,observation}=i===12?{source:{controls:[3,9],body:[["add",1,2],["sub",2,1]]},
    ram:Array.from({length:16},(_,j)=>+(j===1)),observation:{}}:sample(817317,i);
  const a=build(source,observation);
  const scalar=create(prepare(a.devices,[]));
  const proof=verify(a.devices,[],a.proof);
  const calls=[];
  function trial(s,t,measure,wide){
    const b=Buffer.alloc(1624),y=Buffer.alloc(1624);
    write(b,s,t,measure,wide);
    let answer;
    if(wide)answer={...reference(a,[s],t,source.controls,measure),hit:0n};
    else{
      const r=scalar(structuredClone(s),t,measure,Number,0);
      answer={...r,hit:r.hits[0],rounds:r.work.rounds,partial:r.work.partial};
    }
    const end=answer.states[0];
    y.set(end.ram);y[16]=+measure;y[17]=end.flags;y[18]=end.pc;y.writeUInt16LE(end.regs,20);
    let tail=answer.partial;
    if(answer.hit&&!tail){
      let before=structuredClone(s),n=0;
      for(let j=0;j<answer.elapsed;j++){
        if(before.pc===s.pc)n=0;
        scalar.tick(before,[]);n++;
      }
      tail=n;
    }
    y.writeUInt16LE(tail,22);y.writeBigUInt64LE(answer.hit,24);
    encode(y,584,answer.elapsed);encode(y,1104,answer.rounds);
    calls.push(b,y);count++;
  }
  for(let j=0;j<5;j++){
    const s={...a.start[0],ram:ram.slice()};
    s.ram[source.controls[0]]^=j;
    const boundary=scalar(structuredClone(s),1,true,Number,0).elapsed;
    for(const t of [boundary-1,boundary,boundary+1])trial(s,t,false,false);
    const until=scalar(structuredClone(s),65536,false,Number,0);
    if(until.hits[0])trial(s,until.elapsed,false,false);
    for(const n of [0,1,64,250,256,257,8192,65539])trial(s,n,false,false);
    for(const n of [1,3,55,333])trial(s,n,true,false);
    if(!observation.publish&&!j){
      trial(s,1n<<32n,true,true);
      trial(s,(1n<<88n)+123456n,false,true);
      trial(s,(1n<<139n)+994n,true,true);
    }
  }
  input.push(pack(proof,{profiles:2}),Buffer.from([calls.length/2]),...calls);
}
const bytes=Buffer.concat(input);
const exec=file=>spawnSync(file,[],{input:bytes,encoding:"utf8",timeout:60000});
const run=exec(dir+"/audit");
assert.equal(run.status,0,run.stderr);
assert.equal(Number(run.stdout),count);
const code=fs.readFileSync("native/plan.c","utf8");
const mutants=[
  ["out[i]=y[i]&15","out[i]=y[i]&7"],
  ["c->prefix[m]<=t","c->prefix[m]<t"],
  ["bound>=at","bound>at+1"],
  ["hit=p->rows[c->ids[stop]].hit","hit=p->rows[c->ids[stop]].hit^1"],
  ["j<tail;j++","j+1<tail;j++"],
  ["if((laps.v[j/32]","if((laps.v[0]"],
  ["suffix+j+1,m","m,suffix+j+1"],
  ["s.flags;io[18]","(s.flags^4);io[18]"],
  ["scale(&rounds,&laps,period,align+","scale(&rounds,&laps,period,1+align+"]
];
for(const [before,after] of mutants){
  assert.equal(code.split(before).length,2);
  fs.writeFileSync(dir+"/mutant.c",code.replace(before,after));
  execFileSync("gcc",["-std=c17","-O2","-Inative","-I../..",dir+"/mutant.c","tests/audit.c","-o",dir+"/mutant"]);
  const r=exec(dir+"/mutant");
  assert.equal(r.status,7,before+" "+r.stderr);
  assert.match(r.stderr,/different result at case/);
}
console.log(JSON.stringify({count,rejected:mutants.length}));
