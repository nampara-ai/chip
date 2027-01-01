"use strict";
const ContinuitySearch=(()=>{
  const {reject}=typeof module!=="undefined"?require("../../confluence/web/stages.js"):Stages;
  const copy=s=>({...s,ram:s.ram.slice()});
  const key=s=>65536*s.pc+(s.regs&65520);
  function direct(board,scalar,initial,t,round,unit,cap){
    const s=copy(initial),counts=board.wires.map(()=>0);
    let rounds=0,partial=0,time=0,hit=0n;
    while((round?rounds:time)<t&&!hit){
      if(time>=cap)reject("direct execution budget before requested boundary");
      hit=scalar.tick(s,counts);
      time++;partial++;
      if(!((s.pc^initial.pc)&board.mask)){rounds++;partial=0}
    }
    return {states:[s],hits:[hit],counts:counts.map(unit),elapsed:unit(time),
      work:{mode:"dense",steps:unit(time),folded:unit(0),rounds:unit(rounds),partial:unit(partial),cuts:0}};
  }
  function merge(q,counts,j,entry,initial,mask){
    const x=BigInt(j),w=q.work;
    const aligned=!((entry.pc^initial.pc)&mask);
    return {states:q.states,hits:q.hits,elapsed:q.elapsed+x,counts:q.counts.map((c,i)=>c+BigInt(counts[i])),
      work:{mode:"bridge",method:w.mode,entry:entry.pc,prefix:x,steps:x+w.steps,folded:w.folded,cuts:0,
        rounds:null,partial:null,aligned,tail:w}};
  }
  function seek(board,scalar,s,t,ready,tryAt,options){
    let state=copy(s),counts=board.wires.map(()=>0);
    const seen=new Set([key(s)]),tried=new Set([key(s)]);
    let prev=null,attempts=0;
    for(let j=1;j<=512&&j<=t;j++){
      const op=board.bytes[state.pc];
      const hit=scalar.tick(state,counts);
      if(hit||BigInt(j)===t)return direct(board,scalar,s,t,false,BigInt,512);
      const k=key(state);
      if(tried.has(k))continue;
      const repeat=seen.has(k);
      seen.add(k);
      const resident=ready(k);
      if(!resident&&(!repeat||attempts>=options.anchors))continue;
      if(!resident&&prev!==null&&prev===state.regs>>>4&&(op>>4)<13)continue;
      prev=state.regs>>>4;
      tried.add(k);
      if(!resident)attempts++;
      const r=tryAt(copy(state),t-BigInt(j));
      if(r)return merge(r,counts,j,state,s,board.mask);
    }
    return null;
  }
  function cycle(board,scalar,initial,t,byRound,cap){
    const s=copy(initial),counts=board.wires.map(()=>0);
    let hits=0n,elapsed=0,rounds=0,partial=0;
    const point=()=>({...copy(s),counts:counts.slice(),elapsed,rounds});
    let mark=point(),width=1;
    function step(){
      hits=scalar.tick(s,counts);
      elapsed++;partial++;
      if(!((s.pc^initial.pc)&board.mask)){rounds++;partial=0}
    }
    while((byRound?rounds:elapsed)<t&&!hits){
      if(elapsed>=cap)return null;
      step();
      if(hits||(byRound?rounds:elapsed)>=t)break;
      const len=elapsed-mark.elapsed;
      if(mark.pc===s.pc&&mark.regs===s.regs&&mark.flags===s.flags&&mark.ram.every((v,i)=>v===s.ram[i])){
        const dr=rounds-mark.rounds;
        if(byRound&&!dr)reject("cycle excludes requested return");
        const q=byRound?(t-BigInt(rounds)-1n)/BigInt(dr):(t-BigInt(elapsed))/BigInt(len);
        const folded=q*BigInt(len),added=q*BigInt(dr);
        const gain=counts.map((v,i)=>q*BigInt(v-mark.counts[i]));
        const anchor=rounds;
        const rest=byRound?t-added:t-folded;
        while((byRound?rounds:elapsed)<rest)step();
        if(hits||elapsed-mark.elapsed>2*len)throw Error("invalid cycle");
        return {states:[s],elapsed:folded+BigInt(elapsed),hits:[hits],
          counts:counts.map((v,i)=>BigInt(v)+gain[i]),
          work:{mode:"orbit",steps:BigInt(elapsed),folded,rounds:added+BigInt(rounds),
            partial:BigInt(partial)+(!dr&&anchor===rounds?folded:0n),period:len,cuts:0}};
      }
      if(len===width){mark=point();width*=2}
    }
    return {states:[s],hits:[hits],counts:counts.map(BigInt),elapsed:BigInt(elapsed),
      work:{mode:"dense",steps:BigInt(elapsed),folded:0n,rounds:BigInt(rounds),partial:BigInt(partial),cuts:0}};
  }
  return {key,direct,seek,cycle};
})();
if(typeof module!=="undefined")module.exports=ContinuitySearch;
