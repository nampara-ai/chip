"use strict";
const Circuit=(()=>{
  const cpu=typeof module!=="undefined"?require("../../dispatch/web/compiler.js"):ID4;
  const engine=typeof module!=="undefined"?require("../web/context.js"):Context;
  const alternative=typeof module!=="undefined"?require("../adaptive/engine.js"):Alternative;
  function create(width,k,initial){
    if(![4,8,16].includes(width)||!Number.isInteger(k)||!(k&1)||k<1||k>15||
      !Number.isInteger(initial)||initial<0||initial>15)throw RangeError("Invalid controls");
    const entry=221,rom=Array(256).fill(0),watches=[],wires=[],r=k>1?1:0;
    const order=Array.from({length:width},(_,j)=>(5*j+11)&15);
    const s={pc:entry,regs:0xa10e|(k<<4),flags:12,ram:Array(16).fill(0)};
    for(const [i,x] of order.entries()){
      const end=i===width-1;
      const code=[176+x,0,i?18:17,192+x,end?0:227,i?248:251,0,0];
      code.forEach((op,j)=>rom[(entry+8*i+j)&255]=op);
      s.ram[x]=end?initial:i?15:16-k+r;
      watches.push({op:[255,192+x]});
      wires.push({source:0,target:0,trigger:1n<<BigInt(i),field:"ram",index:x,
        digit:end?order[0]:x,mode:"xor",scale:end?1:0,bias:0});
    }
    watches.push({...watches.at(-1),ram:[[order[0],1,1]]});
    wires.push({...wires.at(-1),trigger:1n<<BigInt(width),mode:"add",scale:0,bias:8});
    const devices=[{rom,watches,publish:0n}];
    const hit=cpu.compile([{...devices[0],publish:1n<<BigInt(width-1)}],wires,"dense").run([s],256);
    const first=BigInt(hit.elapsed),base=16n**BigInt(width-1),step=BigInt(k);
    const lower=base-step+BigInt(r),start=lower+BigInt(initial)*base;
    function lane(live){
      const links=structuredClone(wires);
      if(!live)links.at(-1).bias=0;
      const p=engine.compile(devices,links),d=cpu.compile(devices,links,"dense");
      const c=p.certificate([s]),orbit=p.orbit([s]);
      if(c.peak!==k||c.method!==(k===1?"rank":"context"))throw Error("Handoff check failed");
      const table=[],seen=new Map();
      let x=lower,y=BigInt(initial);
      while(!seen.has(x*16n+y)){
        seen.set(x*16n+y,table.length);
        const gap=(base-x+step-1n)/step,u=x+gap*step-base;
        y=(y+1n)&15n;
        x=((u^y)+(live?(u&1n)*8n:0n))&15n;
        table.push({gap,jump:x-u,odd:u&1n,x});
      }
      const at=seen.get(x*16n+y),fold=(name)=>table.slice(at).reduce((a,v)=>a+v[name],0n);
      const period=fold("gap"),gain=fold("jump"),fires=fold("odd");
      if(period!==orbit.ramPeriod)throw Error("Period check failed");
      function boundary(n){
        let progress=n*step,odd=0n,rest=n;
        for(let i=0;i<table.length;i++){
          if(i===at){
            const laps=rest/period;
            rest%=period;progress+=laps*gain;odd+=laps*fires;
          }
          const t=table[i];
          if(rest<t.gap)break;
          rest-=t.gap;progress+=t.jump;odd+=t.odd;
        }
        const ram=s.ram.slice(),counts=[];
        let factor=1n;
        for(const digit of order){
          counts.push(factor===1n?n:(start%factor+progress)/factor);
          ram[digit]=Number(((start+progress)/factor)&15n);
          factor*=16n;
        }
        const clocks=7n*counts.reduce((a,v)=>a+v,0n)-n;
        counts.push(odd);
        return {ram,counts,clocks};
      }
      function check(q,round,n){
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
        const x=q.states[0],y=tail.states[0];
        if(BigInt(q.elapsed)!==time||x.regs!==y.regs||x.flags!==y.flags||x.pc!==y.pc||
          x.ram.some((v,j)=>v!==y.ram[j])||q.hits[0]||q.counts.some((v,j)=>BigInt(v)!==prior.counts[j]+BigInt(tail.counts[j]))||
          (q.work.mode==="context"&&(BigInt(q.work.rounds)!==a||BigInt(q.work.partial)!==time-boundary(a).clocks)))
          throw Error("Endpoint check failed");
      }
      function ask(round,n){
        const q=p[round?"measureBig":"runBig"]([s],n);
        check(q,round,n);
        return q;
      }
      const root=Number(table[0].x),again=BigInt(1+Math.ceil((16-root)/k));
      return {ask,check,period,orbit,d,again,root,method:c.method,peak:c.peak};
    }
    function policy(hint,revised=false){
      const plan=(revised?alternative:engine).compile(devices,wires,"auto",{uses:hint});
      return n=>{
        const q=plan.run([s],n);
        live.check(q,false,BigInt(n));
        return q.work.selection;
      };
    }
    const live=lane(true),silent=lane(false);
    return {width,order,k,first,r,start:s,live,silent,policy};
  }
  return {create};
})();
if(typeof module!=="undefined")module.exports=Circuit;
