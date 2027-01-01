"use strict";
const {heap}=require("./heap.js");
const {apply,action}=require("./state.js");
const {ensure}=require("./schema.js");
function rank(w,n){return (n+BigInt(w.phase))/BigInt(w.every)}
function build(proof,plans,contract,pricing,mode,budget){
  const {nodes,wires,links}=Object.assign({},proof.program,{links:proof.links});
  const isMachine=nodes.map(n=>n.kind==="machine");
  const commands=wires.map(w=>action(nodes[w.to],w.action));
  const eager=mode==="eager",fold=mode!=="ordered"&&!eager;
  const output=nodes.map(()=>[]),privateIds=[];
  for(const [j,w] of wires.entries()){
    if(fold&&links[j].type==="Accumulate")privateIds.push(j);
    else output[w.from].push(j);
  }
  const kinds=output.map(ids=>Array.from(new Set(ids.map(j=>wires[j].event))));
  return function advance(input,dt,watch){
    const {state:s,end}=contract.begin(input,dt,watch),start=s.t;
    const times=nodes.map(()=>start),calendar=heap(nodes.length),parts=s.parts;
    const initial=parts.map(x=>x.pulses);
    const work={spans:nodes.map(()=>0),cuts:0,forecasts:0,invalidations:0,commuted:0n,probes:0,
      blocks:0,prefixes:0,misses:0,trials:{base:0,proof:0,ns:0}};
    let hit=null;
    function move(i,t){
      const at=times[i],span=t-at;
      if(!span)return;
      ensure(span>0n,"time reversal");
      if(isMachine[i])parts[i]=plans[i].advance(parts[i],span);
      else{
        const r=pricing.settle(i,parts[i],at,span,work);
        s.calls+=r.calls;s.clocks+=r.clocks;parts[i]=r.cell;
        work.blocks+=r.work.blocks;work.prefixes+=r.work.prefixes??0;
      }
      work.spans[i]++;times[i]=t;
    }
    function forecast(i){
      const t=times[i],x=parts[i],observed=i===watch?.node;
      if(t===end||!output[i].length&&!observed)return;
      work.forecasts++;
      if(isMachine[i]){
        let k=observed?1n:null;
        for(const j of output[i]){
          const w=wires[j],d=BigInt(w.every),next=d-(x.pulses+BigInt(w.phase))%d;
          if(k===null||next<k)k=next;
        }
        const gap=plans[i].select(x,k);
        if(gap!==null&&t+gap<=end)calendar.add({id:i,t:t+gap,events:{pulse:[]}});
      }else{
        let horizon=end,events={};
        const query=observed&&!kinds[i].includes(watch.event)?[watch.event,...kinds[i]]:kinds[i];
        const zeros=x.q.map(()=>0n);
        const scratch={...x,idle:0n,blocked:zeros,shipped:zeros};
        for(const event of query){
          let r;
          for(;;){
            work.probes++;
            try{r=plans[i].advance({t,cells:[scratch]},horizon-t,{cell:0,event});break}
            catch(e){
              if(!(e instanceof RangeError)||e.message!=="event budget exhausted"||horizon-t<=1n)throw e;
              const half=(horizon-t)>>1n,cap=65536n*BigInt(nodes[i].config.period);
              horizon=t+(half<cap?half:cap);events={};
            }
          }
          if(r.hit){
            if(r.hit.t<horizon){horizon=r.hit.t;events={}}
            events[event]=r.hit.lanes;
          }
        }
        if(horizon<end||Object.keys(events).length)calendar.add({id:i,t:horizon,events});
      }
    }
    for(const i of nodes.keys())forecast(i);
    while(calendar.peek()){
      ensure(++work.cuts<=budget,"interaction budget exhausted");
      const t=calendar.peek().t,dirty=new Set(),deliver=[];
      while(calendar.peek()?.t===t){
        const {id,events}=calendar.pop();
        dirty.add(id);move(id,t);
        if(id===watch?.node&&events[watch.event])hit={t,node:id,event:watch.event,lanes:events[watch.event]};
        for(const j of output[id]){
          const w=wires[j];
          if(events[w.event]&&(w.every===1||!( (parts[id].pulses+BigInt(w.phase))%BigInt(w.every))))deliver.push(j);
        }
      }
      if(eager)for(const i of nodes.keys())move(i,t);
      deliver.sort((a,b)=>a-b);
      for(const j of deliver){
        const target=wires[j].to;
        move(target,t);
        apply(parts[target],commands[j]);s.counts[j]++;
        if(!dirty.has(target)){
          work.invalidations++;
          calendar.remove(target);
          dirty.add(target);
        }
      }
      if(hit||t===end)break;
      for(const i of dirty)forecast(i);
    }
    s.t=hit?.t??end;
    for(const i of nodes.keys())move(i,s.t);
    for(const j of privateIds){
      const w=wires[j],a=w.from,n=rank(w,parts[a].pulses)-rank(w,initial[a]);
      apply(parts[w.to],commands[j],n);
      s.counts[j]+=n;
      work.commuted+=n;
    }
    return {state:s,hit,work};
  };
}
module.exports={build};
