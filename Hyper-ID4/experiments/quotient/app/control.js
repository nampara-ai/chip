"use strict";
const Lab=(()=>{
  const common=typeof module!=="undefined";
  const engine=common?require("../web/quotient.js"):Quotient;
  const scalar=common?require("../../dispatch/web/compiler.js"):ID4;
  const key=s=>[s.pc,s.regs,s.flags,...s.ram].join(",");
  function create(example,mode){
    const {devices,wires}=structuredClone(example.board);
    const [dev]=devices;
    dev.publish=0n;
    for(const w of wires)w.trigger=BigInt(w.trigger);
    const d=scalar.compile(devices,wires,"dense");
    const locate=scalar.compile([{...dev,publish:BigInt(example.publish)}],wires,"dense");
    const s=example.states[0],z=example.states[mode==="live"?1:2];
    const p=engine.compile(devices,wires,"quotient"),proof=p.diagram([s]);
    const order=proof.stages.map(t=>t.digit),last=proof.actions.at(-1);
    const diff=order.filter(j=>s.ram[j]!==z.ram[j]);
    if(diff.length!==1)throw Error("Inconsistent starting pair");
    function lane(start){
      const publish=locate.run([start],256);
      if(!publish.hits[0])throw Error("Missing transfer");
      const first=BigInt(publish.elapsed);
      const before=d.run([start],Number(first)-1).states[0];
      let id=last.roots[start.ram[order.at(-1)]];
      while(id<0){
        const node=last.decisions[-id-1];
        id=node.children[before.ram[node.test]];
        if(id===null)throw Error("Unreachable edge");
      }
      const seen=new Map(),samples=[];
      let state=start,clocks=0n,counts=wires.map(()=>0n);
      while(!seen.has(key(state))){
        if(samples.length>=1024)throw Error("Orbit check limit");
        seen.set(key(state),samples.length);
        samples.push({state,clocks,counts});
        let t=0;
        do{
          if(++t>256)throw Error("Return too long");
          const q=d.run([state],1);
          counts=counts.map((v,j)=>v+BigInt(q.counts[j]));
          state=q.states[0];clocks++;
        }while(state.pc!==start.pc);
      }
      const mu=seen.get(key(state)),head=samples[mu],duration=clocks-head.clocks;
      const period=BigInt(samples.length-mu),gains=counts.map((v,j)=>v-head.counts[j]);
      function record(i){
        const n=Number(i);
        if(n<samples.length)return samples[n];
        const laps=(i-BigInt(mu))/period,a=samples[Number(i-laps*period)];
        return {state:a.state,counts:a.counts.map((v,j)=>v+laps*gains[j]),clocks:a.clocks+duration*laps};
      }
      function verify(q,byRound,n){
        const t=byRound?record(n).clocks:n;
        const laps=t<head.clocks?0n:(t-head.clocks)/duration;
        const local=t-laps*duration;
        const index=samples.findLastIndex(r=>r.clocks<=local);
        const r=samples[index],part=local-r.clocks,u=d.run([r.state],Number(part));
        if(q.elapsed!==t||q.hits[0]||q.work.partial!==part||q.work.rounds!==BigInt(index)+period*laps||
          key(q.states[0])!==key(u.states[0])||q.counts.some((v,j)=>v!==r.counts[j]+gains[j]*laps+BigInt(u.counts[j])))
          throw Error("Endpoint disagrees with the scalar orbit");
      }
      const plan=engine.compile(devices,wires,"quotient");
      function ask(byRound,n){
        const r=plan[byRound?"measureBig":"runBig"]([start],n);
        verify(r,byRound,n);
        return r;
      }
      return {start,first,id,before,period,ask,verify,second:record(2n).clocks-record(1n).clocks};
    }
    const a=lane(s),b=lane(z);
    if(a.first!==b.first||(a.id===b.id)!==(mode==="dead"))throw Error("Inconsistent action");
    return {order,a,b,stage:order.indexOf(diff[0]),first:a.first,peak:proof.peak,rows:proof.rows,classes:proof.stages.at(-1).classes};
  }
  return {create};
})();
if(typeof module!=="undefined")module.exports=Lab;
