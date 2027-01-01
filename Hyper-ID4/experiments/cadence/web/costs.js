"use strict";
const Cell=require("../../foundry/web/cell.js");
let bank;
function compile(){
  const images={},units={};
  function unit(kind,k=null){
    const u=Cell.compile(kind,k),s=u.image;
    units[s.name]=u;
    images[s.name]=s;
    return u;
  }
  const check=(ok)=>{if(!ok)throw Error("incompatible guest cost law")};
  function scan(u,rule){
    const dims=u.image.radices;
    for(let j=0;j<u.image.rows;j++){
      let n=j;
      const input=dims.map(()=>0);
      for(let i=dims.length-1;i>=0;i--){
        input[i]=n%dims[i];
        n=Math.floor(n/dims[i]);
      }
      const {result,cost}=u.lookup(input);
      check(cost===rule(input,result));
    }
  }
  const constant=u=>{
    const {min,max}=u.image;
    check(min===max);
    return min;
  };
  const admit=constant(unit("admit")),edge=constant(unit("edge")),a=unit("adjust");
  const adjust=a.lookup([0,0,0]).cost,flux=a.lookup([0,0,1]).cost-adjust;
  scan(a,([q,p,m],[v,c,b])=>{
    check(v+16*(c-b)===q+p-m);
    return adjust+flux*(b-c);
  });
  let signal,dispatch,selected;
  const summary=[];
  for(let k=0;k<16;k++){
    const sig=unit("signal",k),d=unit("dispatch",k),s=unit("summary",k);
    signal??=constant(sig);
    check(signal===constant(sig));
    dispatch??=d.lookup([0,0,0,0]).cost;
    selected??=d.lookup([1,0,1,0]).cost-dispatch;
    scan(d,(_,out)=>dispatch+selected*out[0]);
    const row=Array.from({length:16},(_,j)=>s.lookup([j,0,0]).cost);
    scan(s,([j])=>row[j]);
    summary.push(Object.freeze(row));
  }
  const cost=Object.freeze({signal,dispatch,selected,admit,edge,adjust,flux,summary:Object.freeze(summary)});
  return Object.freeze({cost,images:Object.freeze(images),units:Object.freeze(units)});
}
function library(){
  return bank??=compile();
}
function costs(){return library().cost}
function encode(c){
  const bytes=[c.signal,c.dispatch,c.selected,c.admit,c.edge,c.adjust,c.flux,...c.summary.flat()];
  if(!bytes.every(x=>Number.isInteger(x)&&x>=0&&x<=255))throw RangeError("cost field");
  return Buffer.from(bytes);
}
module.exports={library,costs,encode};
