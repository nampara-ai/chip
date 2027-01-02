"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {normalize,ensure,num,list,shape,event}=require("../../mosaic/web/schema.js");
const {time,nat}=require("../../mosaic/web/state.js");
const {compose}=require("../../mosaic/web/product.js");
const parent=require("../../invariant/web/invariant.js");
const batch=require("../../invariant/batch/compose.js");
const {sparse}=require("../../invariant/web/sparse.js");
const {forget}=require("./forget.js");
const paired=require("./paired.js");
const kernel=require("./kernel.js");
const fields=["t","counts","calls","clocks","parts"],part=["q","age","x","rounds","pulses"];
function snapshot({nodes,wires},s,w){
  shape(s,fields);
  if(w!=null){
    shape(w,["node","event"]);
    event(nodes[num(w.node,0,nodes.length-1)],w.event);
  }
  const counts=list(s.counts,wires.length,wires.length).map(x=>nat(x));
  const parts=list(s.parts,nodes.length,nodes.length).map((a,i)=>{
    shape(a,part);
    const {rows,width}=nodes[i],q=num(a.q,0,rows.length-1)|0;
    const age=num(a.age,0,rows[q].delay-1)|0;
    const x=list(a.x,width,width).map(v=>num(v,0,15)|0);
    ensure(nat(a.pulses)<=nat(a.rounds));
    return {q,age,x,rounds:a.rounds,pulses:a.pulses};
  });
  return {t:time(s.t),counts,calls:nat(s.calls),clocks:nat(s.clocks),parts};
}
function candidates(program){
  const seen=new Map();
  for(const w of program.wires)if(w.action.op!=="goto"){
    const k=w.to*16+w.action.digit,v=seen.get(k);
    if(v&&w.from===v.from&&w.every===v.every&&w.phase===v.phase)return true;
    seen.set(k,w);
  }
  return false;
}
function compile(spec,opts){
  if(opts!==undefined||spec?.nodes?.some?.(n=>n?.kind==="cell"))return parent.compile(spec,opts);
  const program=normalize(spec),{nodes,wires}=program;
  const initial=()=>({t:0n,counts:wires.map(()=>0n),calls:0n,clocks:0n,
    parts:nodes.map(n=>({q:0,age:0,x:Array(n.width).fill(0),rounds:0n,pulses:0n}))});
  let baseline,adapter,config,current,wrapper;
  const together=()=>wrapper??=batch.compile(program);
  const certificate=()=>together().certificate(),verify=claim=>together().verify(claim);
  const base=()=>baseline??=parent.compile(program);
  const native=(...args)=>base().native(...args),orbit=(...args)=>base().orbit(...args);
  const fast=(s,t,w)=>t===0n?{state:snapshot(program,s,w)}:native(s,t,w);
  const raw={program,initial,orbit,native:fast,advance:(...args)=>base().advance(...args)};
  function effective(){
    if(!config){
      if(candidates(program)){
        adapter=together();
        verify(certificate());
      }
      config=adapter?{...raw,program:adapter.certificate().reduced}:raw;
    }
    return config;
  }
  function describe(s,options,claim){
    const p=effective();
    const law=require("./feedback.js").build(p,s,options,claim?.inner);
    if(claim)ensure(equal(claim.relation,adapter?certificate():null)&&law.cost().accepted&&equal(claim.program,program)&&equal(claim.inner,law.proof()),"feedback mismatch");
    return Object.freeze({...law,proof:()=>law.cost().accepted?
      structuredClone({type:"Concord",program,relation:adapter?certificate():null,inner:law.proof()}):null});
  }
  const feedback=(s,cap)=>describe(s,cap);
  function verifyFeedback(s,claim,cap){
    const copy=structuredClone(claim);
    shape(copy,["type","program","relation","inner"]);
    ensure(copy.type==="Concord","feedback type");
    return describe(s,cap,copy);
  }
  function session(options={}){
    shape(options,["uses","profiles","attempts","reuse","meter","probe"]);
    const uses=num(options.uses??1,1,1000000),capacity=num(options.profiles??4,1,64);
    num(options.attempts??256,1,4096);
    for(const k of ["reuse","meter","probe"])if(options[k]!=null)ensure(typeof options[k]==="boolean");
    const validated={...options},depends=wires.some(w=>w.action.op==="goto");
    const single=!depends&&nodes.every(n=>n.rows.length===1);
    let quick,stream,old,choice,attempt=0,hits=0;
    let price=0;
    if(single)for(const w of wires){
      const r=nodes[w.from].rows[0];
      if(r.emit)price+=1/(w.every*r.delay);
    }
    const depths=[],routes=Object.create(null);
    function choose(s,t,w){
      if(choice===undefined){
        choice=(single?(kernel.build(raw)??forget(raw,sparse)):depends?paired.build(raw):null)??null;
        if(!choice&&single)stream=sparse(raw);
      }
      if(choice){
        const answer=choice.advance(s,t,w);
        if(answer)return answer;
      }
      if(stream&&t<=1000000000n&&price*Number(t)<=32768)return stream(s,t,w);
      if(t>1000000000n){
        for(const [i,law] of depths.entries())if(law.matches(s)){
          depths.splice(i,1);depths.unshift(law);hits++;
          return law.advance(s,t,w);
        }
        if(!depends&&quick===undefined){
          const p=effective();
          quick=require("../../invariant/web/trajectory.js").build(p);
        }
        if(quick?.accepted)return quick.advance(s,t,w);
        const law=feedback(s);
        attempt++;
        if(law.cost().accepted){
          if(depths.length===capacity)depths.pop();
          depths.unshift(law);
          return law.advance(s,t,w);
        }
      }
      if(!old){
        effective();
        old=(adapter??base()).session(validated);
      }
      return old.advance(s,t,w);
    }
    function advance(s,t,w){
      const r=choose(s,t,w),key=r.work.route;
      routes[key]=(routes[key]??0)+1;
      return r;
    }
    const info=()=>({uses,routes:{...routes},attempt,hits,profiles:depths.length,fallback:old?.info()});
    return Object.freeze({advance,info});
  }
  const auto=()=>current??=session();
  const plan={program,initial,native,orbit,session,feedback,verifyFeedback,certificate,verify,
    kernel:()=>kernel.build(raw),verifyKernel:claim=>{const law=kernel.build(raw);ensure(law&&equal(law.proof(),structuredClone(claim)),"kernel mismatch");return law},advance:(s,t,w)=>auto().advance(s,t,w),info:()=>auto().info(),base};
  return Object.freeze(plan);
}
module.exports=Object.freeze({compile,compose:(plans,wires)=>compose(compile,plans,wires)});
