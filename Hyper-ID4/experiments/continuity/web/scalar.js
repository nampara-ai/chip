"use strict";
const ContinuityScalar=(()=>{
  function step(s,board){
    const pc=s.pc,op=board.bytes[pc],kind=op>>4,x=op&15;
    let shift=(x>>2)*4,f=s.flags,v=-1;
    const a=(s.regs>>>shift)&15,b=(s.regs>>>((x&3)*4))&15;
    s.pc=(pc+1)&255;
    switch(kind){
      case 1:case 2:{
        const y=kind===2?b^15:b;
        v=a+y+Number(kind===2);
        f=(~(a^y)&(a^v)&8)|((v>>>3)&2);
        break;
      }
      case 3:v=a&b;break;
      case 4:v=a|b;break;
      case 5:v=a^b;break;
      case 6:v=a^15;break;
      case 7:v=a<<1;f=(f&8)|((a>>2)&2);break;
      case 8:v=a>>1;f=(f&8)|((a&1)<<1);break;
      case 9:s.regs=(s.regs&65520)|x;break;
      case 10:s.regs=(s.regs&~(15<<shift))|(b<<shift);break;
      case 11:v=s.ram[x];shift=0;break;
      case 12:s.ram[x]=s.regs&15;break;
      case 13:case 14:case 15:
        if(kind===15||(f&(kind===13?1:2)))s.pc=(pc+(x^8)-8)&255;
        break;
    }
    if(v>=0){
      v&=15;
      s.regs=(s.regs&~(15<<shift))|(v<<shift);
      s.flags=(f&10)|((v&8)>>1)|Number(v===0);
    }
    let bits=0n;
    scan:for(const w of board.checks[pc]){
      if(((s.pc^w.pv)&w.pm)||((s.regs^w.rv)&w.rm)||((s.flags^w.fv)&w.fm))continue;
      for(const [i,m,y] of w.ram)if((s.ram[i]^y)&m)continue scan;
      bits|=w.bit;
    }
    return bits;
  }
  function create(board){
    const wires=board.wires,order=[];
    for(const mode of ["set","xor","add"])for(let i=0;i<wires.length;i++)if(wires[i].mode===mode)order.push(i);
    const buffer=new Int8Array(wires.length);
    function apply(s,bits,counts){
      for(let i=0;i<wires.length;i++){
        const w=wires[i];
        if(!(bits&w.trigger)){buffer[i]=-1;continue}
        counts[i]++;
        const x=w.field==="ram"?s.ram[w.index]:w.field==="flags"?s.flags:
          ((w.field==="pc"?s.pc:s.regs)>>>(4*w.index))&15;
        buffer[i]=(x*w.scale+w.bias)&15;
      }
      for(const i of order)if(buffer[i]>=0){
        const {mode,digit}=wires[i],x=buffer[i],y=s.ram[digit];
        s.ram[digit]=mode==="set"?x:mode==="xor"?x^y:(x+y)&15;
      }
    }
    function tick(s,counts){
      const bits=step(s,board);
      if(bits)apply(s,bits,counts);
      return bits&board.publish;
    }
    function run(s,n,round,unit,retained){
      const start=s.pc,counts=Array(wires.length).fill(0);
      let elapsed=0,rounds=0,partial=0,hit=0n,cuts=0;
      while((round?rounds:elapsed)<n&&!hit){
        hit=tick(s,counts);
        elapsed++;
        partial++;
        if(!((s.pc^start)&board.mask)){rounds++;partial=0}
        else if(round&&partial===256&&!hit){cuts++;break}
      }
      const z=unit(0),work={mode:"dense",method:"dense",admission:"dense",search:"off",lookups:0,
        rounds:unit(rounds),steps:unit(elapsed),partial:unit(partial),folded:z,compiled:z,skips:z,
        intervals:0,built:0,tail:null,comparisons:0,probes:0,joined:false,shared:false,restored:false,
        retained,evicted:0,interior:false,hops:0,depth:0,searches:0,reusedClocks:z,projected:false,
        cuts,replays:0,groups:1,switches:0};
      return {states:[s],elapsed:unit(elapsed),hits:[hit],counts:counts.map(unit),work};
    };
    run.tick=tick;
    return run;
  }
  return {create};
})();
if(typeof module!=="undefined")module.exports=ContinuityScalar;
