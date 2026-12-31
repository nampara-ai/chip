"use strict";
const Circuit=(()=>{
  const cpu=typeof module!=="undefined"?require("../../dispatch/web/compiler.js"):ID4;
  const engine=typeof module!=="undefined"?require("../web/feedback.js"):Feedback;
  function create(width,k,initial){
    const entry=43,rom=Array(256).fill(0),watches=[],wires=[];
    const order=Array.from({length:width},(_,j)=>(5*j+11)&15);
    const s={pc:entry,regs:0xa90e|(k<<4),flags:12,ram:Array(16).fill(0)};
    const inv=Array.from({length:16},(_,i)=>i).find(i=>i*k%16===1);
    if(!inv||![4,8,16].includes(width))throw Error("Invalid circuit");
    for(const [i,x] of order.entries()){
      const end=i===width-1;
      const code=[176+x,0,17,192+x,end?0:211,i?248:251,0,0];
      code.forEach((op,j)=>rom[(entry+8*i+j)&255]=op);
      s.ram[x]=end?initial:16-k;
      watches.push({op:[255,192+x]});
      wires.push({source:0,target:0,trigger:1n<<BigInt(i),field:"ram",index:x,
        digit:end?order[0]:x,mode:"xor",scale:end?1:0,bias:0});
    }
    const devices=[{rom,watches,publish:0n}];
    const firstHit=cpu.compile([{...devices[0],publish:1n<<BigInt(width-1)}],wires,"dense").run([s],256);
    const first=BigInt(firstHit.elapsed);
    const diff=firstHit.states[0].ram[order[0]];
    const top=BigInt(initial*inv%16),base=16n**BigInt(width-1),start=base-1n+top*base;
    function lane(live){
      const links=structuredClone(wires);
      if(!live)links.at(-1).scale=0;
      const p=engine.compile(devices,links),d=cpu.compile(devices,links,"dense");
      const orbit=p.orbit([s]);
      const phases=Array.from({length:16},(_,j)=>live?(top+1n+BigInt(j))%16n:0n);
      const gain=phases.reduce((a,c)=>a+c,0n),period=base*16n-gain;
      if(orbit.ramPeriod!==period)throw Error("Period check failed");
      function boundary(n){
        let advance=n;
        if(n>0n){
          advance+=(n-1n)/period*gain;
          let pending=(n-1n)%period;
          for(const x of phases){
            advance+=x;
            if(pending<base-x)break;
            pending-=base-x;
          }
        }
        const ram=s.ram.slice(),counts=[];
        let factor=1n;
        for(const x of order){
          counts.push(factor===1n?n:(start%factor+advance)/factor);
          ram[x]=Number((start+advance)/factor%16n)*k%16;
          factor*=16n;
        }
        return {clocks:7n*counts.reduce((a,v)=>a+v,0n)-n,ram,counts};
      }
      function check(r,round,n){
        let a=n;
        if(!round){
          a=0n;
          let b=n/6n+1n;
          while(a+1n<b){
            const m=(a+b)/2n;
            if(boundary(m).clocks<=n)a=m;else b=m;
          }
        }
        const time=round?boundary(n).clocks:n;
        const prior=boundary(a?a-1n:0n),residual=time-prior.clocks;
        if(residual<0n||residual>512n)throw Error("Invalid residual");
        const tail=d.run([{...s,ram:prior.ram}],Number(residual));
        const x=r.states[0],y=tail.states[0];
        if(r.elapsed!==time||r.work.rounds!==a||r.work.partial!==time-boundary(a).clocks||
          x.regs!==y.regs||x.flags!==y.flags||x.pc!==y.pc||x.ram.some((v,j)=>v!==y.ram[j])||
          r.hits[0]||r.counts.some((v,j)=>v!==prior.counts[j]+BigInt(tail.counts[j])))throw Error("Endpoint check failed");
      }
      function ask(round,n){
        const r=p[round?"measureBig":"runBig"]([s],n);
        check(r,round,n);
        return r;
      }
      return {ask,check,period,orbit,d};
    }
    return {width,order,k,first,diff,start:s,live:lane(true),silent:lane(false)};
  }
  return {create};
})();
if(typeof module!=="undefined")module.exports=Circuit;
