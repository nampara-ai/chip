"use strict";
const ClockOracle=(()=>{
  const presets=[
    {name:"12-bit carry",value:248,span:16,offset:7,description:"Increment a three-digit counter. Carries lengthen the round.",
      bytes:[0xb0,0x11,0xc0,0xd2,0xfc,0xb1,0x11,0xc1,0xd2,0xf7,0xb2,0x11,0xc2,0xf3,0,0]},
    {name:"12-bit borrow",value:264,span:16,offset:8,description:"Decrement three digits. Borrows take a second return path.",
      bytes:[0xb0,0x21,0xc0,0xe2,0xf2,0xfb,0xb1,0x21,0xc1,0xe2,0xf2,0xfa,0xb2,0x21,0xc2,0xf1]},
    {name:"Gated update",value:88,span:8,offset:7,description:"Update a second digit unless the first wraps to zero.",
      bytes:[0xb0,0x11,0xc0,0xd4,0xb1,0x21,0xc1,0x00]}
  ];
  const maxClock=2**48,maxRounds=2**40;
  const hex=(n,size=1)=>n.toString(16).toUpperCase().padStart(size,"0");
  const mod=(x,d)=>(x%d+d)%d;
  const clone=s=>({...s,ram:s.ram.slice()});
  const signed=v=>v>=8?v-16:v;
  const nz=v=>Number(v===0)+4*Number(v>=8);
  const nibble=(r,index)=>Math.floor(r/16**index)%16;
  function describe(op){
    const k=Math.floor(op/16),v=op%16,d="R"+Math.floor(v/4),b="R"+v%4;
    const words=["NOP","ADD","SUB","AND","OR","XOR","NOT","SHL","SHR","LDI","MOV","LD","ST","JZ","JC","JMP"];
    const arg=op===0?"":k>=13?String(signed(v)):
      k===0||k===9||k>=11?String(v):k>=6&&k<=8&&v%4===0?d:d+", "+b;
    return {word:words[k],arg};
  }
  function step(rom,s){
    const op=rom[s.pc],k=Math.floor(op/16),v=op%16;
    let d=Math.floor(v/4);
    const a=nibble(s.regs,d),b=nibble(s.regs,v%4);
    let result,flags=s.flags,jump=false,update=false;
    if(k===1||k===2){
      const r=k===1?a+b:a-b;
      const t=k===1?signed(a)+signed(b):signed(a)-signed(b);
      result=mod(r,16);
      flags=2*Number(k===1?r>15:r>=0)+8*Number(t>7||t< -8);
      update=true;
    }else if(k>2&&k<=8){
      result=k===3?a&b:k===4?a|b:k===5?a^b:k===6?15-a:k===7?a*2%16:Math.floor(a/2);
      if(k===7||k===8)flags=(flags&8)+2*(k===7?Number(a>=8):a%2);
      update=true;
    }else if(k===9||k===11){
      d=0;
      result=k===9?v:s.ram[v];
      update=k===11;
    }else if(k===10)result=b;
    else if(k===12)s.ram[v]=s.regs%16;
    else jump=k===15||k===13&&!!(s.flags&1)||k===14&&!!(s.flags&2);
    if(result!==undefined){
      s.regs+=(result-nibble(s.regs,d))*16**d;
      if(update)s.flags=(flags&10)+nz(result);
    }
    s.pc=mod(s.pc+(jump?signed(v):1),256);
  }
  function advance(rom,s,t){
    const v=clone(s);
    for(let j=0;j<t;j++)step(rom,v);
    return v;
  }
  function machine(bytes,repeat,state){
    if(!Array.isArray(bytes)||!bytes.length||bytes.length>256||bytes.some(b=>!Number.isInteger(b)||b<0||b>255))throw Error("Use 1 to 256 bytes of ROM.");
    if(repeat&&256%bytes.length)throw Error("The tile length must divide 256.");
    const rom=Array.from({length:256},(_,i)=>repeat?bytes[i%bytes.length]:bytes[i]||0);
    let period=1;
    while(period<256&&!rom.every((x,i)=>x===rom[i%period]))period*=2;
    return {rom,period,start:clone(state),bytes:bytes.slice(),repeat,preset:-1};
  }
  function example(index,value=presets[index].value){
    if(!Number.isSafeInteger(value)||value<0||value>=(index===2?256:4096))throw Error("Initial value outside the counter.");
    const ram=Array.from({length:16},(_,i)=>nibble(value,i));
    return Object.assign(machine(presets[index].bytes,true,{pc:0,regs:16,flags:0,ram}),{preset:index,value});
  }
  function pulses(board,n,divisor){
    const base=board.preset===1?4095-board.value:board.value;
    return Math.floor((base%divisor+n)/divisor);
  }
  function cost(board,n){
    if(board.preset<0)throw Error("No closed form for a custom image.");
    const low=pulses(board,n,16);
    return board.preset===2?8*n-3*low:5*n+(board.preset?6:4)*low+3*pulses(board,n,256);
  }
  function boundary(board,n){
    if(!n)return clone(board.start);
    const s=clone(board.start);
    const triple=board.preset!==2;
    let v,down=board.preset===1;
    if(triple){
      const x=mod(board.value+(down?-n:n),4096);
      for(let i=0;i<3;i++)s.ram[i]=nibble(x,i);
      const off=down?15:0;
      v=s.ram[s.ram[0]!==off?0:s.ram[1]!==off?1:2];
      s.pc=16*(pulses(board,n,down?256:16)%16);
    }else{
      s.ram[0]=(board.value+n)%16;
      s.ram[1]=mod(board.start.ram[1]-n+pulses(board,n,16),16);
      down=s.ram[0]!==0;
      v=down?s.ram[1]:s.ram[0];
      s.pc=8*(n%32);
    }
    s.regs=16+v;
    s.flags=nz(v)+2*Number(down?v!==15:v===0)+8*Number(down?v===7:v===8);
    return s;
  }
  function path(board,s){
    const state=clone(s),bytes=[];
    const residue=s.pc%board.period;
    do{
      bytes.push({pc:state.pc,op:board.rom[state.pc]});
      step(board.rom,state);
    }while(state.pc%board.period!==residue&&bytes.length<256);
    return {bytes,next:state,cut:state.pc%board.period!==residue};
  }
  function exact(board,unit,target){
    if(!Number.isSafeInteger(target)||target<0||target>(unit==="clock"?maxClock:maxRounds))throw Error("Target is outside the clock range.");
    if(board.preset<0)return custom(board,unit,target);
    let rounds=target;
    if(unit==="clock"){
      let hi=Math.floor(target/5)+1;
      rounds=0;
      while(hi-rounds>1){
        const m=Math.floor((rounds+hi)/2);
        if(cost(board,m)<=target)rounds=m;
        else hi=m;
      }
    }
    const start=cost(board,rounds),clock=unit==="clock"?target:start;
    const entry=boundary(board,rounds);
    const state=advance(board.rom,entry,clock-start);
    const current=path(board,entry);
    if(current.cut||current.bytes.length!==cost(board,rounds+1)-start)throw Error("Analytical and instruction costs disagree.");
    if(clock<=1048576&&!same(state,advance(board.rom,board.start,clock)))throw Error("Analytical and scalar states disagree.");
    const first=Math.max(0,rounds-16),bars=[];
    for(let n=first;n<first+33;n++){
      const t=cost(board,n);
      bars.push({n,start:t,cost:cost(board,n+1)-t,disabled:t>maxClock});
    }
    return {prefix:t=>exact(board,"clock",t),rounds,start,clock,state,bars,current,blocked:false,method:clock<=1048576?"Formula + scalar":"Formula + tail"};
  }
  function custom(board,unit,target){
    if(target>(unit==="clock"?65536:256))throw Error("Custom images allow 65,536 clocks or 256 rounds.");
    const bars=[];
    let s=clone(board.start),t=0,n=0;
    const past=[];
    for(;;){
      const p=path(board,s);
      const row={n,start:t,cost:p.bytes.length,cut:p.cut,disabled:t>65536};
      const selected=unit==="clock"?target<t+row.cost:n===target;
      if(selected||p.cut){
        const clock=unit==="clock"?target:p.cut&&!selected?t+row.cost:t;
        const blocked=p.cut&&clock>=t+row.cost;
        const fallback=blocked?clock-(t+row.cost):0;
        const state=advance(board.rom,s,clock-t);
        const reference=advance(board.rom,board.start,clock);
        if(!same(state,reference))throw Error("Round walk and scalar states disagree.");
        bars.push(...past,row);
        let a=p,b=n,k=t;
        while(bars.length<33&&!a.cut){
          k+=a.bytes.length;b++;
          a=path(board,a.next);
          bars.push({n:b,start:k,cost:a.bytes.length,cut:a.cut,disabled:k>65536});
        }
        const current=fallback?{bytes:[],cut:true}:p;
        let window=t;
        if(fallback){
          window=t+row.cost+16*Math.floor(fallback/16);
          const shown=advance(board.rom,p.next,window-t-row.cost);
          for(let i=0;i<16;i++){
            current.bytes.push({pc:shown.pc,op:board.rom[shown.pc]});
            step(board.rom,shown);
          }
        }
        return {prefix:t=>exact(board,"clock",t),rounds:n,start:t,window,clock,state,bars,current,blocked,fallback,method:"Scalar stepping"};
      }
      if(past.length===16)past.shift();
      past.push(row);
      t+=row.cost;s=p.next;n++;
    }
  }
  function same(a,b){
    return a.pc===b.pc&&a.regs===b.regs&&a.flags===b.flags&&b.ram.length===16&&a.ram.length===16&&Array.from(a.ram).every((v,i)=>v===b.ram[i]);
  }
  function verify(q,expected){
    const w=q.work,counts=[w.steps,w.compiled,w.folded];
    const ledger=counts.every(v=>Number.isSafeInteger(v)&&v>=0)&&counts.reduce((a,b)=>a+b)===q.elapsed;
    let trace=true;
    if(w.mode==="weighted"){
      if(w.saturated){
        if(!Number.isSafeInteger(w.partial)||w.partial<=0||w.partial>=expected.clock||w.switches!==1||w.cuts!==0)return false;
        const prefix=expected.prefix(expected.clock-w.partial);
        trace=w.rounds===prefix.rounds&&prefix.start===prefix.clock;
      }else trace=w.rounds===expected.rounds&&w.partial===expected.clock-expected.start&&w.cuts===Number(expected.blocked);
    }
    return ledger&&trace&&q.elapsed===expected.clock&&q.states.length===1&&same(q.states[0],expected.state)
      &&q.hits.length===1&&q.hits[0]===0n&&q.counts.length===0;
  }
  return {presets,example,machine,hex,nibble,describe,step,advance,path,exact,same,cost,boundary,verify,maxClock,maxRounds};
})();
if(typeof module!=="undefined")module.exports=ClockOracle;
