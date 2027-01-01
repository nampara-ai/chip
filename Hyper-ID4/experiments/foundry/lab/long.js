"use strict";
const {generator}=require("./discovery.js");
const F=require("../web/foundry.js");
const assert=require("node:assert/strict");
const deadline=1000000000;
function generate(seed,index){
  const r=generator(seed+"/long",index);
  const digits=Array.from({length:16},(_,i)=>i);
  for(let j=15;j;j--){
    const k=r(j+1);
    [digits[j],digits[k]]=[digits[k],digits[j]];
  }
  const [a,b,...x]=digits;
  const body=[["xor",a,b],["bias",a,1+2*r(8)],["add",b,a],["below",b,1+r(15),["bias",a,1+2*r(8)]],
    ["below",b,1+r(15),["add",x[0],x[5]]],["unless",a,r(16),["sub",x[7],x[9]]]];
  for(let i=0;i<14;i++)body.push([r(2)?"add":"sub",x[i],x[(i+1)%14]]);
  for(let i=0;i<9;i++){
    const j=r(14),k=(j+1+r(13))%14;
    body.push([r(2)?"add":"sub",x[j],x[k]]);
  }
  const source={entry:r(256),controls:[a,b],body};
  return {source,s:[{pc:source.entry,regs:17,flags:0,ram:digits.map(()=>r(16))}]};
}
function search(seed,n){
  const accepted=[],attempts=[];
  for(let i=0;i<96&&accepted.length<n;i++){
    const {source,s}=generate(seed,i),a=F.build(source);
    const law=F.discover(a.devices,[],s);
    assert(law&&law.controls.length===2);
    const p=F.compile(a.devices,[],law);
    const {period,lap,lead}=p.run(s,deadline).work;
    assert.equal(lead,0);
    const row={index:i,period,lap};
    attempts.push(row);
    if(period<80)continue;
    let z=s;
    const init=s[0].ram;
    for(let k=1;k*lap<=deadline;k++){
      z=p.measure(z,period).states;
      if(z[0].ram.every((v,j)=>v===init[j])){row.repeat=k*lap;break}
    }
    if(!row.repeat)accepted.push(i);
  }
  return {attempts,accepted};
}
module.exports={generate,search,deadline};
if(require.main===module)console.log(JSON.stringify(search("dev",3)));
