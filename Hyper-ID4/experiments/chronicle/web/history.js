"use strict";
const ChronicleHistory=(()=>{
  const clone=x=>structuredClone(x);
  function time(t){
    if(typeof t==="bigint"&&t>=0n)return t;
    if(Number.isSafeInteger(t)&&t>=0)return BigInt(t);
    throw RangeError("nonnegative exact clock required");
  }
  function append(prev,t,value,kind,input){
    const up=[];
    if(prev)up.push(prev);
    for(let i=0;i<up.length;i++){
      const x=up[i].up[i];
      if(x)up.push(x);
    }
    return {up,t,value:clone(value),kind,input:clone(input),length:1+(prev?.length||0),
      edits:Number(kind==="edit")+(prev?.edits||0)};
  }
  function floor(x,t){
    if(x.t<=t)return x;
    for(let i=x.up.length-1;i>=0;i--)if(x.up[i]&&x.up[i].t>t)x=x.up[i];
    return x.up[0];
  }
  function create(initial,advance,apply){
    function branch(head){
      function at(clock){
        const t=time(clock),p=floor(head,t);
        return t===p.t?clone(p.value):clone(advance(clone(p.value),t-p.t,p.t));
      }
      function add(clock,kind,input){
        const t=time(clock);
        if(t<head.t)throw RangeError("fork before editing retained history");
        const prior=at(t);
        const value=kind==="edit"?apply(prior,clone(input)):prior;
        head=append(head,t,value,kind,input);
        return clone(head.value);
      }
      function entries(){
        const rows=[];
        for(let p=head;p;p=p.up[0])if(p.kind==="edit")rows.push({t:p.t,edit:clone(p.input)});
        return rows.reverse();
      }
      return Object.freeze({at,entries,edit:(t,e)=>add(t,"edit",e),checkpoint:t=>add(t,"checkpoint"),
        fork:t=>branch(floor(head,time(t))),
        info:()=>({last:head.t,entries:head.length,edits:head.edits,levels:head.up.length})});
    }
    return branch(append(null,0n,initial,"origin"));
  }
  return Object.freeze({create});
})();
if(typeof module!=="undefined")module.exports=ChronicleHistory;
