"use strict";
function generator(seed,index){
  let x=(parseInt(String(seed),10)^Math.imul(index+1,0x9e3779b9))>>>0;
  for(const c of String(seed))x=Math.imul(x^c.charCodeAt(0),16777619);
  return n=>{
    x=(x+0x6d2b79f5)|0;
    let y=Math.imul(x^(x>>>15),x|1);
    y^=y+Math.imul(y^(y>>>7),y|61);
    return Math.floor((((y^(y>>>14))>>>0)/2**32)*n);
  };
}
function sample(seed,index){
  const r=generator(seed,index);
  const digits=Array.from({length:16},(_,i)=>i);
  for(let i=15;i>0;i--){
    const j=r(i+1);
    [digits[i],digits[j]]=[digits[j],digits[i]];
  }
  const [a,b,p,q]=digits,payload=digits.slice(2);
  const choose=list=>list[r(list.length)];
  const op=()=>choose(["copy","add","sub","bias","set","not","shl"]);
  function action(){
    const name=op(),i=choose(payload);
    return ["not","shl"].includes(name)?[name,i]:[name,i,r(16)];
  }
  const body=[["xor",a,b],["bias",a,1+r(15)],["add",b,a],
    ["below",a,1+r(15),["add",p,q]],["unless",b,r(16),["sub",q,p]]];
  const count=3+r(7);
  for(let i=0;i<count;i++){
    const c=choose([a,b]),d=c===a?b:a;
    const next=choose([action(),action(),[choose(["and","or","xor","sub","add"]),c,d],
      [choose(["shr","shl","not"]),c],["bias",c,r(16)]]);
    body.push(r(3)?next:[choose(["below","unless"]),d,1+r(15),next]);
  }
  body.push(["wait",r(12)]);
  const entry=r(256),source={entry,controls:[a,b],body};
  const watches=[
    {ram:[[a,15,r(16)],[b,3,r(4)]],op:[240,192]},
    {op:[255,81],flags:[5,r(2)|r(2)<<2]},
    {pc:[255,(entry+1)&255],regs:[15,r(16)]},
    {pc:[255,entry],ram:[[b,15,r(16)]]}
  ];
  const publish=[0n,1n,3n,15n,9n][index%5];
  return {source,ram:digits.map(()=>r(16)),observation:{watches,publish}};
}
module.exports={sample,generator};
function raw(seed,index){
  const r=generator(String(seed)+"/loop",index);
  const a=r(16),offset=1+r(15),b=(a+offset)&15;
  const c=[1,2,3,4,5,6,7,9,10,11,12,13,14][r(13)];
  const kind=[3,4,5,8][r(4)],pc=r(256);
  const rom=Array.from({length:256},()=>r(256));
  const words=[176+a,18,192+a,212,176+b,16*kind+1,192+b,176+a,216,248];
  words.forEach((v,i)=>{rom[(pc+i)&255]=v});
  const watches=[{op:[255,192+b],ram:[[a,7,r(8)],[b,3,r(4)]]},
    {pc:[255,(pc+3)&255],flags:[1,1]}, {pc:[255,(pc+7)&255],regs:[15,r(16)]}];
  const publish=[0n,1n,5n,7n][index%4];
  const start=[{pc,regs:(r(16)<<12)|0xf00|(c<<4),flags:3,ram:Array.from({length:16},()=>r(16))}];
  return {devices:[{rom,watches,publish}],wires:[],start,a,b,c,kind};
}
module.exports.raw=raw;
