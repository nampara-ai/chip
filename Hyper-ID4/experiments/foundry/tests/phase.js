"use strict";
const assert=require("node:assert/strict");
const F=require("../web/foundry.js");
const {create}=require("../../continuity/web/scalar.js");
const {prepare}=require("../../confluence/web/stages.js");
const {check}=require("./native.js");
let deadlines=0,counts=0,refused=0,wide=0;
for(const transient of [false,true]){
  const body=[["bias",0,1],["below",0,9,["add",2,3]],["unless",0,2,["sub",3,2]],
    ["below",0,7,["set",4,6]],["add",5,4]];
  if(transient)body.unshift(["set",1,8]);
  const a=F.build({controls:transient?[0,1]:[0],body,entry:247});
  const p=F.compile(a.devices,[],a.proof,{profiles:1});
  const limits=[0,1,2].map(powerBits=>F.compile(a.devices,[],a.proof,{profiles:1,powerBits}));
  const step=create(prepare(a.devices,[]));
  for(const q of [-1,...Array.from({length:16},(_,j)=>j)]){
    const s=[{...a.start[0],ram:Array.from({length:16},(_,i)=>i)}];
    s[0].ram[0]=q<0?0:q;
    s[0].ram[1]=q<0?0:8;
    const cold=F.compile(a.devices,[],a.proof);
    for(let k=0;k<=65;k++){
      const d=step(structuredClone(s[0]),k,true,Number,0);
      check(p.measure(s,k),d);
      counts++;
      for(const dt of [-1,0,1]){
        if(dt+d.elapsed<0)continue;
        const t=dt+d.elapsed;
        const y=step(structuredClone(s[0]),t,false,Number,0);
        check(p.run(s,t),y);
        deadlines++;
      }
      for(const [j,plan] of limits.entries()){
        const lead=Number(transient&&q<0);
        if(k-lead>=16*2**j){
          assert.throws(()=>plan.measure(s,k),F.Refusal);refused++;
        }else check(plan.measure(s,k),d);
      }
    }
    for(const t of [2n**64n-1n,2n**128n,2n**134n+62n]){
      check(p.runBig(s,t),cold.runBig(s,t));
      check(p.measureBig(s,t),cold.measureBig(s,t));
      wide+=2;
    }
  }
  assert.equal(p.info().evictions,0);
}
console.log(JSON.stringify({counts,deadlines,refused,wide}));
