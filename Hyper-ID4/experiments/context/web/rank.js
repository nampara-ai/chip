"use strict";
const Rank=(()=>{
  const digit=x=>Number.isInteger(x)&&x>=0&&x<16;
  const byte=x=>Number.isInteger(x)&&x>=0&&x<256;
  function prepare(cert,width){
    if(!cert||!Array.isArray(cert.stages)||!Number.isInteger(width)||width<0||width>512)return null;
    const {entry,regs,phase,stages}=cert;
    const size=stages.length,top=size-1;
    if(size<1||size>16||!byte(entry)||!byte(phase)||(phase&(phase+1))||
      !Number.isInteger(regs)||regs<0||regs>65535||(regs&15))return null;
    const digits=[],levels=[],zero={rounds:0n,clocks:0n,counts:Array(width).fill(0n),keep:15,flags:0,
      reg:0,delta:0,hit:null};
    function sum(a,b){
      if(!a.clocks)return b;
      if(!b.clocks)return a;
      const hit=a.hit??(b.hit?{rounds:a.rounds+b.hit.rounds,clocks:a.clocks+b.hit.clocks}:null);
      const counts=new Array(width);
      for(let j=0;j<width;j++)counts[j]=a.counts[j]+b.counts[j];
      return {rounds:a.rounds+b.rounds,clocks:a.clocks+b.clocks,counts,
        keep:a.keep&b.keep,flags:(a.flags&b.keep)|b.flags,reg:b.reg,delta:(a.delta+b.delta)&255,hit};
    }
    function walk(ram,n){
      const values=[],pre=[zero];
      for(let i=0;i<n;i++){
        const u=ram[digits[i]];
        values.push(u);
        pre.push(sum(pre[i],levels[i].distance[u]));
      }
      return {values,pre,total:pre[n]};
    }
    let prefix=zero,used=0,max=0;
    for(let i=0;i<size;i++){
      const st=stages[i];
      if(!st||!byte(st.pc)||!Array.isArray(st.digits)||st.digits.length!==1||
        !Array.isArray(st.rows)||st.rows.length!==16||((st.pc-entry-prefix.delta)&phase))return null;
      const d=st.digits[0];
      if(!digit(d)||used&(1<<d))return null;
      used|=1<<d;digits.push(d);
      const edges=[],marker=Array(16).fill(-1),distance=Array(16),paths=Array(16);
      let gate=-1,carry=null;
      for(let u=0;u<16;u++){
        const r=st.rows[u];
        if(!r||!Array.isArray(r.out)||r.out.length!==16||!digit(r.next)||r.next!==r.out[d]||
          !Number.isInteger(r.cost)||r.cost<1||r.cost>256||!byte(r.delta)||!byte(r.exit)||
          ((st.pc+r.delta-r.exit)&255)||typeof r.more!=="boolean"||typeof r.hit!=="boolean"||
          !digit(r.reg)||!digit(r.flags)||!digit(r.keep)||(r.flags&r.keep)||
          !Array.isArray(r.counts)||r.counts.length!==width)return null;
        if(r.more!==!!((r.exit^entry)&phase))return null;
        for(let j=0;j<16;j++)if((used&(1<<j))?!digit(r.out[j]):r.out[j]!==-1)return null;
        const counts=new Array(width);
        for(let j=0;j<width;j++){
          const v=r.counts[j];
          if(!Number.isInteger(v)||v<0||v>r.cost)return null;
          counts[j]=BigInt(v);
        }
        const charge=sum(prefix,{rounds:r.more?0n:1n,clocks:BigInt(r.cost),counts,
          reg:r.reg,flags:r.flags,keep:r.keep,delta:r.delta,hit:r.hit?{rounds:0n,clocks:0n}:null});
        if(charge.clocks>256n)return null;
        if(charge.hit)charge.hit={rounds:0n,clocks:0n};
        if(r.more){
          if(i===top||gate!==-1)return null;
          gate=u;carry=charge;
        }else{
          max=Math.max(max,Number(charge.clocks));
          const next=r.next,lower=walk(r.out,i);
          edges[u]={next,charge,lower,total:sum(charge,lower.total)};
        }
      }
      if(i<top){
        if(gate===-1)return null;
        prefix=carry;marker.fill(gate);
      }else{
        for(let u=0;u<16;u++){
          let x=u,seen=0;
          while(!(seen&(1<<x))){seen|=1<<x;x=edges[x].next}
          let m=x;
          for(let y=edges[x].next;y!==x;y=edges[y].next)m=Math.min(m,y);
          marker[u]=m;
        }
      }
      for(const p of marker)distance[p]=zero;
      for(let u=0;u<16;u++){
        let x=u;
        const path=[];
        while(!distance[x]){
          if(path.length===16)return null;
          path.push(x);x=edges[x].next;
        }
        while(path.length){
          const y=path.pop();
          distance[y]=sum(edges[y].total,distance[x]);x=y;
        }
      }
      levels.push({marker,edges,distance,paths});
    }
    const marks=levels.map(l=>l.marker[0]),cycles=new Map();
    function path(i,u,loop){
      const {marker,edges,paths}=levels[i];
      if(!loop&&paths[u])return paths[u];
      const cells=[],totals=[zero];
      let x=u;
      while(x!==marker[u]||(loop&&cells.length===0)){
        cells.push(x);
        totals.push(sum(totals.at(-1),edges[x].total));
        x=edges[x].next;
      }
      const table={cells,totals,total:totals.at(-1)};
      if(loop)cycles.set(u,table);
      else paths[u]=table;
      return table;
    }
    let cached;
    function model(s){
      if(s.pc!==entry||(s.regs&65520)!==regs)throw RangeError("wrong rank specialization");
      if(cached&&digits.every((d,i)=>cached.initial.values[i]===s.ram[d]))return cached;
      const initial=walk(s.ram,size),p=levels[top].marker[initial.values[top]];
      const cycle=cycles.get(p)??path(top,p,true),a=initial.total,b=cycle.total;
      const hit=a.hit??(b.hit?{rounds:a.rounds+b.hit.rounds,clocks:a.clocks+b.hit.clocks}:null);
      cached={initial,p,cycle,hit};
      return cached;
    }
    function info(s){
      const {initial,p,cycle,hit}=model(s),markers=marks.slice();
      markers[top]=p;
      return {method:"rank",degree:cycle.total.rounds,rate:cycle.total.clocks,
        headRounds:initial.total.rounds,headClocks:initial.total.clocks,markers,
        firstPublicRound:hit?hit.rounds+1n:null};
    }
    function query(s,target,round,unit,scalar){
      const {initial,p,cycle,hit}=model(s);
      const weight=round?"rounds":"clocks",stop=hit&&hit[weight]<target;
      let t=stop?hit[weight]:target;
      let inspected=0,applied=0,lookups=0,comparisons=0,skips=0n;
      let elapsed=0n,rounds=0n,partial=0n,steps=0n,hits=[0n];
      const state={...s,ram:s.ram.slice()},counts=Array(width).fill(0n);
      function consume(a,n=1n){
        if(!a.clocks||!n)return;
        if(a.hit)throw Error("rank crossed publication");
        applied++;
        t-=a[weight]*n;
        elapsed+=a.clocks*n;rounds+=a.rounds*n;
        state.pc=(state.pc+Number(n&255n)*a.delta)&255;
        state.regs=regs|a.reg;
        state.flags=(state.flags&a.keep)|a.flags;
        for(let j=0;j<width;j++)counts[j]+=a.counts[j]*n;
      }
      let seed=initial,loop=false;
      inspected++;
      if(t>=initial.total[weight]){
        consume(initial.total);
        loop=true;
        inspected++;
        if(t>=cycle.total[weight]){
          skips=t/cycle.total[weight];
          consume(cycle.total,skips);
        }
      }
      for(let i=top;i>=0;i--){
        const pre=loop?zero:seed.pre[i],u=loop?p:seed.values[i];
        const d=digits[i],l=levels[i];
        inspected++;
        if(t<pre[weight]){state.ram[d]=u;continue}
        consume(pre);
        const table=loop?cycle:path(i,u,false);
        loop=false;
        let lo=0,hi=table.cells.length;
        if(hi&&t){
          lookups++;
          while(lo<hi){
            const j=(lo+hi+1)>>1;
            comparisons++;inspected++;
            if(table.totals[j][weight]<=t)lo=j;
            else hi=j-1;
          }
        }
        consume(table.totals[lo]);
        const x=lo===table.cells.length?l.marker[u]:table.cells[lo];
        state.ram[d]=x;
        if(!t||lo===table.cells.length){
          for(let j=0;j<i;j++)state.ram[digits[j]]=marks[j];
          break;
        }
        const e=l.edges[x];
        inspected++;
        if(t<e.charge[weight]){
          for(let j=0;j<i;j++)state.ram[digits[j]]=marks[j];
          break;
        }
        consume(e.charge);
        state.ram[d]=e.next;
        seed=e.lower;
      }
      if(t<0n||t>256n||(round&&t))throw Error("rank remainder");
      if(stop||t){
        const n=Number(round?BigInt(max):target-elapsed>BigInt(max)?BigInt(max):target-elapsed);
        const q=scalar(state,n);
        hits=q.hits;steps=BigInt(q.elapsed);
        elapsed+=steps;
        for(let j=0;j<width;j++)counts[j]+=BigInt(q.counts[j]);
        Object.assign(state,q.states[0]);
        if(!((state.pc^entry)&phase))rounds++;
        else partial=steps;
      }
      if(!hits[0]&&(round?rounds:elapsed)!==target)throw Error("rank endpoint");
      const work={mode:"context",method:"rank",stages:size,rows:size*16,probes:0,
        inspected,applied,lookups,comparisons,skips:unit(skips),rounds:unit(rounds),steps:unit(steps),
        folded:unit(elapsed-steps),partial:unit(partial),compiled:unit(0n),cuts:0,replays:0,groups:1,switches:0};
      return {states:[state],hits,counts:counts.map(unit),elapsed:unit(elapsed),work};
    }
    return {query,info};
  }
  return {prepare};
})();
if(typeof module!=="undefined")module.exports=Rank;
