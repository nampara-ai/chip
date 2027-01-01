"use strict";
function random(seed){
  if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295)throw RangeError("uint32 draw required");
  let v=seed;
  return n=>{
    v=(v+0x6d2b79f5)>>>0;
    let z=Math.imul(v^(v>>>15),1|v);
    z^=z+Math.imul(z^(z>>>7),z|61);
    return Math.floor(((z^(z>>>14))>>>0)*n/4294967296);
  };
}
function sample(rand,i,held){
  const control=rand(16),ids=Array.from({length:16},(_,j)=>j).filter(k=>k!==control);
  for(let j=ids.length-1;j;j--){
    const k=rand(j+1);
    [ids[j],ids[k]]=[ids[k],ids[j]];
  }
  const get=()=>ids[rand(15)];
  const kind=()=>["sub","add","copy"][rand(3)];
  const body=[["add",ids[0],ids[1]],["unless",rand(16),["add",ids[1],ids[2]]]];
  const width=rand(6)+3;
  for(let k=0;k<width;k++){
    const a=[kind(),get(),rand(16)];
    body.push(rand(3)?a:["below",rand(16),a]);
  }
  if(held){
    body.splice(rand(body.length),0,["repeat",2,[["bias",ids[2],rand(15)+1],["sub",ids[0],ids[2]]]]);
    body.push(["below",rand(15)+1,["copy",ids[3],ids[0]]],["unless",rand(16),["wait",1+rand(4)]]);
  }
  const source={control,body,step:rand(16),double:i%5===0,entry:i%2?rand(256):255-rand(16)};
  const ram=Array.from({length:16},()=>rand(16));
  const target=rand(16),watch={ram:[[control,15,target]]};
  const watches=[watch,{...watch,op:[240,192]},{op:[240,176],ram:[[control,15,target]]}];
  const observation=i%3===0?{watches,publish:7n}:{};
  return {source,ram,observation};
}
module.exports={sample,random};
