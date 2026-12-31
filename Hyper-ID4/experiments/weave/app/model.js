"use strict";
const Scope=(()=>{
  const modules=typeof module!=="undefined";
  const fast=modules?require("../web/weave.js"):Weave;
  const scalar=modules?require("../../dispatch/web/compiler.js"):ID4;
  const capacity=8192,roots=8,slots=128;
  function board(){
    const rom=[0xb0,0x11,0xc0,0xe5,0xfc,0,0,0,0xb1,0x12,0xc1,0,0xf8];
    const watches=[{op:[255,0xc0]},{op:[255,0xc1]}];
    const devices=[{rom,watches,publish:0n}];
    const feedback={source:0,target:0,digit:0,field:"ram",index:1,bias:0};
    const wires=[{...feedback,trigger:1n,mode:"add",scale:0},{...feedback,trigger:2n,mode:"set",scale:1}];
    return {devices,wires};
  }
  function input(index,mode,drive,turns,pulse=false){
    if(!["flat","triangle","square","ramp"].includes(mode)||!Number.isInteger(drive)||Math.abs(drive)>15||
       !Number.isInteger(turns)||turns<1||turns>512||typeof pulse!=="boolean"||!Number.isSafeInteger(index)||index<0)
      throw Error("Invalid sample");
    const step=index%48;
    const wave={flat:1,triangle:1-Math.abs(step-24)/12,square:step<24?1:-1,ramp:step/23.5-1}[mode];
    return {mode,drive,turns,pulse,applied:Math.round(wave*drive)};
  }
  function check(run,ref,turns){
    const a=run.states[0],b=ref.states[0];
    if(a.pc!==0||b.pc!==0||a.regs!==b.regs||a.flags!==b.flags||
      a.ram.length!==16||b.ram.length!==16||a.ram.some((v,i)=>v!==b.ram[i])||
      run.elapsed!==ref.elapsed||run.hits[0]!==0n||ref.hits[0]!==0n||run.counts.length!==2||
      run.counts.some((v,i)=>v!==ref.counts[i])||ref.counts[0]!==turns||
      ref.elapsed!==5*(turns+ref.counts[1])||ref.work.steps!==ref.elapsed||ref.work.folded!==0||
      run.work.mode!=="weave"||run.work.rounds!==turns||run.work.partial!==0||
      run.work.steps+run.work.folded!==run.elapsed)
      throw Error("Scalar mismatch. Recording paused.");
  }
  function token(x){
    return [x.t,x.event.mode,x.event.drive,x.event.turns,Number(x.event.pulse),x.event.applied,x.old,x.driven,
      x.elapsed,x.pulses,x.regs,x.flags,...x.ram,x.built,x.evicted,x.links,x.retained,x.roots,x.tag,
      x.reused,Number(x.joined),Number(x.interior),Number(x.restored)].join(",");
  }
  function verify(x,y){
    if(token(x)!==token(y))throw Error("Replay diverged at sample "+x.t);
  }
  function create(){
    const {devices,wires}=board();
    const then=performance.now();
    const plan=fast.compile(devices,wires,"weave",{roots,slots,interior:true,share:true});
    const setup=performance.now()-then;
    const direct=scalar.compile(devices,wires,"dense");
    let state={pc:0,regs:0x110,flags:0,ram:Array(16).fill(0)};
    const totals={clocks:0,pulses:0,shared:0,reused:0,joined:0,interior:0,built:0,evicted:0,restored:0,setup,host:0,engine:0,oracle:0,first:0};
    const tape=[];
    function step(e){
      if(tape.length>=capacity)throw Error("Recording full. Replay or reset to continue.");
      const started=performance.now();
      const event=input(tape.length,e.mode,e.drive,e.turns,e.pulse);
      const ram=state.ram.slice(),old=ram[0];
      ram[0]=Math.max(0,Math.min(15,old+event.applied));
      if(event.pulse)ram[1]^=8;
      const s={...state,ram};
      const independent={...s,ram:s.ram.slice()};
      const begin=performance.now();
      const q=plan.measure([s],event.turns);
      const after=performance.now();
      if(!Number.isSafeInteger(q.elapsed)||q.elapsed<=0||q.elapsed>event.turns*10)throw Error("Clock budget mismatch");
      const z=direct.run([independent],q.elapsed);
      check(q,z,event.turns);
      const done=performance.now(),w=q.work,info=plan.info();
      if(info.roots>roots||info.retained>slots||!Number.isInteger(w.reusedClocks)||w.reusedClocks<0||
        w.reusedClocks>q.elapsed||!Number.isInteger(w.hops)||!!w.hops!==w.shared)throw Error("Invalid graph receipt");
      const tag=w.shared?(w.interior?"inside":"edge"):w.built?"build":"local";
      state=q.states[0];
      const row={event,t:tape.length+1,old,driven:independent.ram[0],regs:state.regs,flags:state.flags,ram:state.ram.slice(),
        elapsed:q.elapsed,pulses:q.counts[1],built:w.built,evicted:w.evicted,links:w.hops,retained:info.retained,
        roots:info.roots,tag,reused:w.reusedClocks,joined:w.joined,interior:w.interior,restored:w.restored};
      tape.push(row);
      totals.clocks+=q.elapsed;totals.pulses+=row.pulses;totals.shared+=Number(w.shared);
      totals.reused+=row.reused;totals.joined+=Number(w.joined);totals.interior+=Number(w.joined&&w.interior);
      totals.built+=w.built;totals.evicted+=w.evicted;totals.restored+=Number(w.restored);
      totals.host+=begin-started;totals.engine+=after-begin;totals.oracle+=done-after;
      if(tape.length===1)totals.first=after-begin;
      return row;
    }
    return {tape,step,totals};
  }
  return {create,input,board,check,token,verify,capacity,roots,slots};
})();
if(typeof module!=="undefined")module.exports=Scope;
