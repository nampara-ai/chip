"use strict";
const assert=require("node:assert/strict");
const {calendar}=require("../web/calendar.js");
const {controls}=require("../../lattice/web/clocks.js");
const {compile}=require("../web/axis.js");
const {gcd}=require("../web/phases.js");
let calls=0,ties=0;
function exercise(a,b,k){
  const t=k%3;
  const first=(j,n)=>({from:0,to:0,event:"pulse",every:n,phase:(k*(j+2)+j)%n,
    action:{digit:0,value:(5*k+3*j)&15,op:["set","add","xor"][(t+j)%3]}});
  const wires=[first(0,a),first(1,b)],m=(k*7)&15,h=(k*13+1)&15;
  const spec={nodes:[{kind:"machine",width:1,rows:[{matrix:[[m,h]],delay:1,emit:true,next:0}]}],wires};
  const p=compile(spec),s=p.initial();
  s.parts[0].pulses=BigInt(k+7);
  const budget={work:48000000,tape:262144,space:4000000,lifts:131072,steps:32768};
  const system=controls(p.program,s,budget,{groups:[]});
  const g=calendar(0,system,p.program,s,budget,[0,1]);
  const lcm=a*b/Number(gcd(BigInt(a),BigInt(b)));
  assert.equal(g.info.period,BigInt(lcm));
  let x=k&15;
  const dates=new Set([0,1,a,b,lcm-1,lcm,lcm+1,2*lcm,3*lcm]);
  for(let j=0;j<=3*lcm;j++){
    let changes=0;
    if(j){
      x=(m*x+h)%16;
      for(const wire of wires)if((j+7+k+wire.phase)%wire.every===0){
        const {op,value:v}=wire.action;
        x=op==="add"?(x+v)%16:op==="set"?v:x^v;
        changes++;
      }
      if(changes===2)ties++;
    }
    if(changes||dates.has(j)||j<=b){
      assert.equal(g.advance([k&15],BigInt(j))[0],x,[a,b,k,j].join(","));
      calls++;
    }
  }
}
for(let a=1;a<=19;a++)for(let b=1;b<=19;b++)for(let k=0;k<6;k++)exercise(a,b,k+a*b);
console.log({calls,ties});
