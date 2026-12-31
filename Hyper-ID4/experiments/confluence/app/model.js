"use strict";
const Lab=(()=>{
  const modules=typeof module!=="undefined";
  const fast=modules?require("../web/confluence.js"):Confluence;
  const slow=modules?require("../../dispatch/web/compiler.js"):ID4;
  const key=s=>[s.pc,s.regs,s.flags,...s.ram].join(",");
  const total=q=>q.counts.reduce((a,b)=>a+b,0n);
  const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const need=ok=>{if(!ok)throw Error("The scalar replay disagrees. Display paused.")};
  function check(q,e){
    need(key(q.states[0])===key(e.state)&&q.elapsed===e.t&&q.hits[0]===e.hit&&
      q.work.rounds===e.rounds&&q.work.partial===e.partial&&equal(q.counts,e.counts));
  }
  function orbit(d,dev,wires,last,start){
    const rows=[],events=[],seen=new Map();
    let r={state:start,t:0n,rounds:0n,partial:0n,hit:0n,counts:wires.map(()=>0n)};
    let event=true;
    while(!r.hit&&!seen.has(key(r.state))){
      need(rows.length<200000);
      seen.set(key(r.state),rows.length);
      rows.push(r);
      if(!r.partial&&event){events.push(r);event=false}
      const x=d.run([r.state],1);
      if(dev.rom[r.state.pc]===192+last)event=true;
      const state=x.states[0],back=state.pc===start.pc;
      r={state,t:r.t+1n,rounds:r.rounds+BigInt(back),partial:back?0n:r.partial+1n,
        hit:x.hits[0],counts:r.counts.map((v,i)=>v+BigInt(x.counts[i]))};
    }
    const head=r.hit?null:rows[seen.get(key(r.state))];
    function answer(t){
      if(t<r.t)return rows[Number(t)];
      if(r.hit)return r;
      const length=r.t-head.t,n=(t-head.t)/length,x=rows[Number(t-n*length)];
      return {...x,t,rounds:x.rounds+n*(r.rounds-head.rounds),
        counts:x.counts.map((v,j)=>v+n*(r.counts[j]-head.counts[j]))};
    }
    return {events,answer,end:r};
  }
  function prepare(input,edit,publish){
    const {devices,wires}=structuredClone(input.board),dev=devices[0];
    dev.publish=publish?BigInt(input.public):0n;
    for(const w of wires)w.trigger=BigInt(w.trigger);
    const p=fast.compile(devices,wires,"confluence"),d=slow.compile(devices,wires,"dense");
    const separate=fast.compile(devices,wires,"confluence",{share:false});
    const {states,order}=input;
    const a=edit==="reverse"?states.slow:states.base;
    const left=orbit(d,dev,wires,order.at(-1),a);
    const b=edit==="interior"?left.events[5].state:edit==="reverse"?states.base:states[edit];
    const right=orbit(d,dev,wires,order.at(-1),b);
    const n=10n**100n;
    const one=p.runBig([a],n),two=p.runBig([b],n),control=separate.runBig([b],n);
    check(one,left.answer(n));check(two,right.answer(n));check(control,right.answer(n));
    const link=p.info().join;
    const find=x=>left.events.find(y=>key(x.state)===key(y.state));
    const x=right.events.find(find),y=x&&find(x);
    need(!!link===!!x);
    if(x){
      const match=(r,s)=>key(r.state)===key(link.state)&&r.t===s.clocks&&r.rounds===s.rounds&&equal(r.counts,s.counts);
      need(match(x,link.source)&&match(y,link.donor));
    }
    const start=x?x.t:0n,other=y?y.t:0n;
    function compare(value,aligned){
      const ta=aligned?other+value:value,tb=aligned?start+value:value;
      if(ta<0n||tb<0n)throw Error("The first clock is zero.");
      const u=p.runBig([a],ta),v=p.runBig([b],tb);
      check(u,left.answer(ta));check(v,right.answer(tb));
      const same=key(u.states[0])===key(v.states[0]);
      if(aligned&&value>=0n&&x)need(same&&u.counts.every((c,j)=>c-y.counts[j]===v.counts[j]-x.counts[j]));
      return {u,v,same,ta,tb};
    }
    return {link,compare,start,other,min:start<other?-start:-other,first:one.work.built,
      built:two.work.built,full:control.work.built,stop:right.end.t,before:a,after:b};
  }
  return {prepare,check,total};
})();
if(typeof module!=="undefined")module.exports=Lab;
