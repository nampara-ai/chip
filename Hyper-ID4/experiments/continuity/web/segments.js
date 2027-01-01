"use strict";
const ContinuitySegments=(()=>{
  const tag=s=>(s.pc*65536+s.regs)*16+s.flags;
  const match=(mask,state,expected)=>{
    for(let i=mask;i;i&=i-1){
      const k=31-Math.clz32(i&-i);
      if(state[k]!==expected[k])return false;
    }
    return true;
  };
  function create(board,scalar){
    const heads=new Uint8Array(256);
    board.bytes.forEach((op,i)=>{
      if(op>=208)heads[(i+((op&15)^8)-8)&255]=1;
    });
    const table=new Map(),capacity=8192;
    let count=0;
    function save(row){
      const bank=table.get(row.tag);
      if(bank&&bank.some(r=>r.read===row.read&&r.span===row.span&&match(row.read,row.start,r.start)))return;
      if(count===capacity){table.clear();count=0}
      const list=table.get(row.tag)||[];
      list.unshift(row);
      if(list.length>32)list.pop();
      else count++;
      table.set(row.tag,list);
    }
    function solve(input,budget,cap){
      const s={...input,ram:input.ram.slice()},counts=[],open=new Map();
      let elapsed=0n,steps=0n,hits=0,largest=0n;
      function compose(read,write,span){
        for(const frame of open.values()){
          frame.read|=read&~frame.write;
          frame.write|=write;
        }
        elapsed+=span;
      }
      while(elapsed<budget){
        if(steps+BigInt(hits)>=cap)return null;
        if(heads[s.pc]){
          const id=tag(s),last=open.get(s.pc);
          if(last)save({...last,span:elapsed-last.at,regs:s.regs,flags:s.flags,end:s.ram.slice()});
          open.set(s.pc,{tag:id,at:elapsed,start:s.ram.slice(),read:0,write:0});
          const list=table.get(id),left=budget-elapsed;
          let best=null;
          if(list)for(const r of list)
            if(r.span<=left&&(!best||best.span<r.span)&&match(r.read,s.ram,r.start))best=r;
          if(best){
            s.regs=best.regs;s.flags=best.flags;
            for(let i=best.write;i;i&=i-1){
              const k=31-Math.clz32(i&-i);
              s.ram[k]=best.end[k];
            }
            const stable=id===tag(s)&&match(best.read,s.ram,best.start);
            const span=stable?left-left%best.span:best.span;
            compose(best.read,best.write,span);
            if(span>largest)largest=span;
            hits++;
            continue;
          }
        }
        const op=board.bytes[s.pc],kind=op>>4,mask=1<<(op&15);
        if(scalar.tick(s,counts))throw Error("public signal inside quiet segment");
        compose(kind===11?mask:0,kind===12?mask:0,1n);
        steps++;
      }
      return {states:[s],counts:[],hits:[0n],elapsed,
        work:{mode:"segments",steps,folded:elapsed-steps,rounds:null,partial:null,
          reused:hits,largest,entries:count,cuts:0}};
    }
    return {solve};
  }
  return {create};
})();
if(typeof module!=="undefined")module.exports=ContinuitySegments;
