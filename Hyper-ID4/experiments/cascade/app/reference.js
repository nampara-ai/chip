"use strict";
const Reference=(()=>{
  const scalar=typeof module!=="undefined"?require("../../dispatch/web/compiler.js"):ID4;
  function cycle(stage,start){
    const {mask,operand,subtract,gate}=stage;
    const digits=[start],emits=[],flags=[],offsets=[];
    for(let j=0;j<16;j++){
      const a=digits[j]^mask;
      const result=(a+(subtract?16-operand:operand))%16;
      const carry=subtract?a>=operand:a>=16-operand;
      const overflow=(a^result)&(a^operand^(subtract?0:15))&8;
      digits.push(result);
      emits.push(gate?carry:result===0);
      flags.push(overflow+4*(result>=8)+2*carry+(result===0));
      if(emits[j])offsets.push(BigInt(15-j));
    }
    if(digits[16]!==start||new Set(digits).size!==16)throw Error("Expected a full local cycle");
    return {digits,emits,flags,offsets};
  }
  function query(board,rounds,target){
    if(typeof target!=="bigint"||target<0n||typeof rounds!=="boolean")throw RangeError("Invalid request");
    const {start,devices,wires,stages}=board;
    const tables=stages.map(stage=>cycle(stage,start.ram[stage.digit]));
    const watched=tables.map((_,j)=>(devices[0].publish&(1n<<BigInt(j)))!==0n);
    function prefix(n,counts){
      let total=0n,visits=n;
      for(let j=0;j<tables.length;j++){
        if(watched[j]&&visits)return null;
        if(counts)counts[j]=visits;
        total+=visits;
        if(!visits)break;
        let next=0n;
        for(const offset of tables[j].offsets)next+=(visits+offset)/16n;
        visits=next;
      }
      return 7n*total-n;
    }
    let lo=0n,hi=(rounds?target:target/6n)+1n;
    if(rounds&&!watched.some(Boolean))lo=target;
    while(hi-lo>1n){
      const mid=(hi+lo)/2n,t=prefix(mid);
      if(t===null||(!rounds&&t>target))hi=mid;
      else lo=mid;
    }
    const counts=tables.map(()=>0n),elapsed=prefix(lo,counts);
    const state={pc:start.pc,regs:start.regs,flags:start.flags,ram:start.ram.slice()};
    let touched=lo>0n;
    for(const [j,count] of counts.entries()){
      const t=tables[j],value=t.digits[Number(count%16n)];
      state.ram[stages[j].digit]=value;
      if(touched){
        const last=Number((count-1n)%16n);
        state.regs=(start.regs&65520)|value;
        state.flags=t.flags[last];
        touched=t.emits[last];
      }
    }
    const longest=7n*BigInt(stages.length)-1n;
    const left=rounds?(target===lo?0n:longest):target-elapsed;
    if(!left)return {states:[state],elapsed,counts,hits:[0n]};
    const tail=scalar.compile(devices,wires,"dense").run([state],Number(left<longest?left:longest));
    if(!tail.hits[0]&&(rounds||BigInt(tail.elapsed)!==left))throw Error("Missing publication");
    return {states:tail.states,hits:tail.hits,elapsed:elapsed+BigInt(tail.elapsed),
      counts:counts.map((n,j)=>n+BigInt(tail.counts[j]))};
  }
  return {query};
})();
if(typeof module!=="undefined")module.exports=Reference;
