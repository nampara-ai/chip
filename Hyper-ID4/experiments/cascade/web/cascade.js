"use strict";
const Cascade=(()=>{
  const modules=typeof module!=="undefined";
  const previous=modules?require("../../weighted/web/weighted.js"):Weighted;
  const direct=modules?require("../../dispatch/web/compiler.js"):ID4;
  const maxClock=2**48,maxRounds=2**40,block=256;
  class Refusal extends Error{}
  const reject=message=>{throw new Refusal(message)};
  function range(x,max){
    if(!Number.isSafeInteger(x)||x<0||x>max)throw RangeError("integer outside range");
    return x;
  }
  function copy(list,max,transform=x=>x){
    if(!Array.isArray(list)||list.length>max)throw TypeError("invalid list");
    const result=[];
    for(let i=0;i<list.length;i++){
      if(!(i in list))throw TypeError("missing value");
      result.push(transform(list[i]));
    }
    return result;
  }
  function records(devices,wires){
    const watch=w=>{
      const t={};
      const fields=["op","pc","regs","flags","ram"];
      for(const k of Object.keys(w))if(!fields.includes(k))throw TypeError("unknown watch field");
      for(const k of fields){
        const v=w[k];
        if(v!==undefined)t[k]=k==="ram"?copy(v,256,x=>copy(x,3)):copy(v,2);
      }
      return t;
    };
    const dev=copy(devices,65536,d=>({rom:copy(d.rom,256),publish:d.publish,watches:copy(d.watches,64,watch)}));
    const links=copy(wires,1048576,w=>({source:w.source,target:w.target,trigger:w.trigger,mode:w.mode,
      field:w.field,index:w.index,digit:w.digit,scale:w.scale,bias:w.bias}));
    return [dev,links];
  }
  function one(states){
    if(!Array.isArray(states)||states.length!==1)throw TypeError("one state required");
    const s=states[0],ram=copy(s.ram,16,v=>range(v,15));
    if(ram.length!==16)throw TypeError("RAM");
    return {pc:range(s.pc,255),regs:range(s.regs,65535),flags:range(s.flags,15),ram};
  }
  function prepare(devices,wires){
    if(devices.length!==1)reject("multiple devices");
    if(wires.length>512)reject("wire table budget");
    const {rom,watches,publish}=devices[0],bytes=new Uint8Array(block);
    bytes.set(rom);
    const selected=wires.reduce((a,w)=>a|w.trigger,publish);
    const tests=watches.map((w,i)=>({bit:1n<<BigInt(i),om:w.op?.[0]||0,ov:w.op?.[1]||0,
      pm:w.pc?.[0]||0,pv:w.pc?.[1]||0,rm:w.regs?.[0]||0,rv:w.regs?.[1]||0,
      fm:w.flags?.[0]||0,fv:w.flags?.[1]||0,ram:w.ram||[]})).filter(w=>w.bit&selected);
    let period=block;
    if(!tests.some(w=>w.pm)&&!wires.some(w=>w.field==="pc")){
      for(let p=1;p<block;p*=2)if(bytes.every((b,i)=>b===bytes[i%p])){period=p;break}
    }
    const checks=Array.from(bytes,op=>tests.filter(t=>!((op^t.ov)&t.om)));
    return {bytes,checks,wires,publish,mask:period-1};
  }
  function observe(board,pc,after,regs,regKnown,flags,known,digit,state,counts){
    let fired=0n;
    next:for(const w of board.checks[pc]){
      if(((after^w.pv)&w.pm)||((regs^w.rv)&w.rm&regKnown)||((flags^w.fv)&w.fm&known))continue;
      if((w.rm&~regKnown)||(w.fm&~known))reject("incoming scratch observation");
      for(const [i,m,v] of w.ram){
        if(!m)continue;
        if(i!==digit)reject("nonlocal RAM observation");
        if((state^v)&m)continue next;
      }
      fired|=w.bit;
    }
    if(!fired)return {state,hit:false};
    let set=state,xor=0,add=0;
    for(let j=0;j<board.wires.length;j++){
      const w=board.wires[j];
      if(!(fired&w.trigger))continue;
      counts[j]++;
      if(w.mode!=="set"&&!((w.scale|w.bias)&15))continue;
      if(w.digit!==digit)reject("nonlocal delivery");
      let value=0;
      if(w.scale&15){
        if(w.field==="reg"){
          if(!w.index&&!(regKnown&15))reject("incoming register payload");
          value=(regs>>>(4*w.index))&15;
        }else if(w.field==="flags"){
          if(known!==15)reject("incoming flag payload");
          value=flags;
        }else if(w.field==="ram"){
          if(w.index!==digit)reject("nonlocal payload");
          value=state;
        }else value=(after>>>(4*w.index))&15;
      }
      const y=(value*w.scale+w.bias)&15;
      if(w.mode==="set")set=y;
      else if(w.mode==="xor")xor^=y;
      else add+=y;
    }
    return {state:((set^xor)+add)&15,hit:!!(fired&board.publish)};
  }
  function firstDigit(board,pc){
    for(let t=0;t<block;t++){
      const op=board.bytes[pc],k=op>>4;
      if(k===11)return op&15;
      if(k>=12&&k<15)reject("ambiguous first access");
      pc=(pc+(k===15?((op&15)^8)-8:1))&255;
    }
    reject("no local input");
  }
  function trace(board,entry,start,digit,constants,state){
    let pc=start,r=constants,valid=65520,f=0,known=0,hit=false;
    const counts=Array(board.wires.length).fill(0);
    for(let t=1;t<=block;t++){
      const before=pc,op=board.bytes[pc],k=op>>4,x=op&15;
      const a=x>>2,b=x&3;
      const read=i=>{
        if(!(valid&(15<<(4*i))))reject("incoming register dependency");
        return (r>>>(4*i))&15;
      };
      const write=(i,value)=>{
        r=(r&~(15<<(4*i)))|((value&15)<<(4*i));
        valid|=15<<(4*i);
      };
      const result=(i,v)=>{
        v&=15;
        write(i,v);
        f=(f&10)|(v===0?1:0)|(v>=8?4:0);
        known|=5;
      };
      pc=(pc+1)&255;
      if(k===1||k===2){
        const lhs=read(a),rhs=read(b),sign=k===1?1:-1;
        const total=lhs+sign*rhs;
        const signed=((lhs^8)-8)+sign*((rhs^8)-8);
        f=2*Number(k===1?total>=16:total>=0)+8*Number(signed< -8||signed>7);
        known=15;
        result(a,total);
      }else if(k===3)result(a,read(a)&read(b));
      else if(k===4)result(a,read(a)|read(b));
      else if(k===5)result(a,read(a)^read(b));
      else if(k===6)result(a,15^read(a));
      else if(k===7||k===8){
        const v=read(a);
        f=(f&8)|2*(k===7?v>>3:v&1);
        known|=2;
        result(a,k===7?v<<1:v>>1);
      }else if(k===9)write(0,x);
      else if(k===10)write(a,read(b));
      else if(k===11){
        if(x!==digit)reject("unexpected local read");
        result(0,state);
      }else if(k===12){
        if(x!==digit)reject("nonlocal store");
        state=read(0);
      }else if(k>=13){
        const bit=k===13?1:k===14?2:0;
        if(bit&&!(known&bit))reject("incoming flag dependency");
        if(!bit||(f&bit))pc=(before+(x^8)-8)&255;
      }
      if(board.checks[before].length){
        const event=observe(board,before,pc,r,valid,f,known,digit,state,counts);
        state=event.state;hit||=event.hit;
      }
      const next=board.bytes[pc],back=!((pc^entry)&board.mask);
      if(back||((next>>4)===11&&(next&15)!==digit)){
        if((r&65520)!==constants||valid!==65535)reject("stage does not restore parameters");
        return {next:state,more:!back,cost:t,reg:r&15,flags:f,keep:15^known,counts,
          hit,delta:(pc-start)&255,exit:pc};
      }
    }
    reject("stage exceeds return bound");
  }
  function discover(board,entry,regs){
    let pc=entry,seen=0,max=0,min=0;
    const stages=[];
    for(;;){
      const digit=firstDigit(board,pc);
      if(seen&(1<<digit))reject("revisited RAM stage");
      seen|=1<<digit;
      const rows=Array.from({length:16},(_,v)=>trace(board,entry,pc,digit,regs,v));
      stages.push({pc,digit,rows});
      const next=rows.find(r=>r.more);
      if(!next)break;
      if(rows.some(r=>r.more&&((r.exit^next.exit)&board.mask)))reject("split continuation");
      pc=next.exit;
    }
    for(let j=stages.length-1;j>=0;j--){
      const rows=stages[j].rows;
      max=Math.max(...rows.map(r=>r.cost+(r.more?max:0)));
      min=Math.min(...rows.map(r=>r.cost+(r.more?min:0)));
    }
    if(max>block)reject("round exceeds return bound");
    return {entry,regs,stages,min,max,phase:board.mask};
  }
  const smaller=(a,b)=>a<b?a:b;
  const greater=(a,b)=>a>b?a:b;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function earliest(a,b){
    return a===null?b:b===null?a:smaller(a,b);
  }
  function profile(stage,seed){
    const seen=Array(16).fill(-1),rows=[],cost=[0],events=[0],delta=[0],pulse=[];
    const active=new Map();
    let state=seed,hit=null;
    while(seen[state]===-1){
      const i=rows.length,r=stage.rows[state];
      seen[state]=i;rows.push(r);
      cost.push(cost[i]+r.cost);
      events.push(events[i]+Number(r.more));
      delta.push(delta[i]+r.delta);
      if(r.more)pulse.push(BigInt(i+1));
      if(r.hit&&hit===null)hit=BigInt(i+1);
      for(let j=0;j<r.counts.length;j++)if(r.counts[j]){
        if(!active.has(j))active.set(j,Array(17).fill(0));
        active.get(j)[i+1]=r.counts[j];
      }
      state=r.next;
    }
    const end=rows.length,mu=seen[state],length=end-mu,start=BigInt(mu),period=BigInt(length);
    const weight=BigInt(cost[end]-cost[mu]),flow=BigInt(events[end]-events[mu]);
    const links=[];
    for(const [index,values] of active){
      for(let j=1;j<=end;j++)values[j]+=values[j-1];
      links.push({index,values,cycle:BigInt(values[end]-values[mu])});
    }
    function split(n){
      if(n<BigInt(end))return [0n,Number(n)];
      return [(n-start)/period,mu+Number((n-start)%period)];
    }
    function select(k){
      if(k===null)return null;
      if(k<=BigInt(pulse.length))return pulse[Number(k)-1];
      if(!flow)return null;
      const offset=k-BigInt(events[mu])-1n;
      return offset/flow*period+pulse[events[mu]+Number(offset%flow)];
    }
    function last(n,bit){
      const [q,index]=split(n);
      for(let j=index-1;j>=mu;j--)if(!(rows[j].keep&bit))return {visit:q*period+BigInt(j+1),value:rows[j].flags&bit};
      if(q)for(let j=end-1;j>=mu;j--)if(!(rows[j].keep&bit))
        return {visit:(q-1n)*period+BigInt(j+1),value:rows[j].flags&bit};
      for(let j=Math.min(index,mu)-1;j>=0;j--)if(!(rows[j].keep&bit))
        return {visit:BigInt(j+1),value:rows[j].flags&bit};
      return null;
    }
    return {digit:stage.digit,rows,cost,events,delta,links,start,period,mu,end,weight,flow,
      hit,split,select,last,pcCycle:BigInt(delta[end]-delta[mu])};
  }
  function prepareQuery(image,s){
    const chain=image.stages.map(st=>{
      const v=s.ram[st.digit];
      return st.profiles[v]??=profile(st,v);
    });
    let stop=null,degree=1n,rate=0n,low=0n,high=0n;
    for(const u of chain)degree*=u.period;
    for(let i=chain.length-1;i>=0;i--){
      const u=chain[i];
      stop=earliest(u.hit,u.select(stop));
      const num=degree*u.weight+rate*u.flow;
      if(num%u.period)throw Error("inexact slope");
      const next=num/u.period;
      let a=0n,b=0n;
      for(let j=0;j<u.end;j++){
        const r=BigInt(u.cost[j])*degree+BigInt(u.events[j])*rate-BigInt(j)*next;
        a=smaller(a,r);b=greater(b,r);
      }
      low+=a;high+=b;rate=next;
    }
    function evaluate(n,full=false){
      let count=n,clocks=0n,delta=0n;
      const visits=full?[]:null,counts=full?Array(image.wires).fill(0n):null;
      const state=full?{...s,ram:s.ram.slice()}:null;
      let terminal=null;
      for(const u of chain){
        if(!count)break;
        const [q,j]=u.split(count);
        clocks+=q*u.weight+BigInt(u.cost[j]);
        if(full){
          visits.push(count);
          delta+=q*u.pcCycle+BigInt(u.delta[j]);
          for(const w of u.links)counts[w.index]+=q*w.cycle+BigInt(w.values[j]);
          const row=u.rows[j===u.mu&&q?u.end-1:j-1];
          state.ram[u.digit]=row.next;
          if(!terminal&&!row.more)terminal=row;
        }
        count=q*u.flow+BigInt(u.events[j]);
      }
      if(!full)return clocks;
      if(n){
        state.pc=(s.pc+Number(delta&255n))&255;
        state.regs=(s.regs&65520)|terminal.reg;
        state.flags=terminal.flags;
        for(let bit=1;bit<=8;bit*=2)if(terminal.keep&bit){
          let best=null;
          for(let i=visits.length-1;i>=0;i--){
            const u=chain[i],candidate=u.last(visits[i],bit);
            if(best)best.visit=u.select(best.visit);
            if(candidate&&(!best||candidate.visit>best.visit))best=candidate;
          }
          state.flags|=best?best.value:s.flags&bit;
        }
      }
      return {states:[state],elapsed:clocks,counts,hits:[0n],visits,delta};
    }
    function invert(t){
      const scaled=t*degree;
      let lo=greater(0n,(scaled-high)/rate),hi=(scaled-low)/rate;
      if(stop!==null){
        lo=smaller(lo,stop-1n);hi=smaller(hi,stop-1n);
      }
      const width=hi-lo;
      let probes=0;
      while(lo<hi){
        const mid=(lo+hi+1n)/2n;
        if(evaluate(mid)<=t)lo=mid;
        else hi=mid-1n;
        probes++;
      }
      return {rounds:lo,probes,width};
    }
    function orbit(){
      if(stop!==null)return {firstPublicRound:stop};
      let prefix=0n,period=1n,incoming=0n,frequency=1n;
      for(const u of chain){
        if(incoming<u.start&&frequency){
          const extra=(u.start-incoming+frequency-1n)/frequency;
          prefix+=extra*period;incoming+=extra*frequency;
        }
        const [q,j]=u.split(incoming);
        incoming=q*u.flow+BigInt(u.events[j]);
        const repeat=u.period/gcd(u.period,frequency);
        period*=repeat;
        frequency=frequency*repeat/u.period*u.flow;
      }
      const a=evaluate(prefix,true),b=evaluate(prefix+period,true);
      const pcFactor=256n/gcd(256n,(b.delta-a.delta)&255n),ramPeriod=period;
      period*=pcFactor;
      let lo=0n,hi=prefix+ramPeriod;
      function repeats(n){
        const l=evaluate(n,true).states[0],r=evaluate(n+period,true).states[0];
        return l.pc===r.pc&&l.regs===r.regs&&l.flags===r.flags&&l.ram.every((v,i)=>r.ram[i]===v);
      }
      if(!repeats(hi))throw Error("orbit closure");
      while(lo<hi){
        const mid=(lo+hi)/2n;
        if(repeats(mid))hi=mid;else lo=mid+1n;
      }
      const left=evaluate(lo,true),right=evaluate(lo+period,true);
      return {firstPublicRound:null,ramPeriod,pcFactor,period,prefix:lo,prefixClocks:left.elapsed,
        clocks:right.elapsed-left.elapsed,counts:left.counts.map((x,i)=>right.counts[i]-x)};
    }
    return {chain,evaluate,invert,orbit,stop,degree,rate,low,high};
  }
  function compile(devices,wires,policy="auto",options={}){
    const [d,w]=records(devices,wires);
    if(policy!=="auto"&&policy!=="cascade")return previous.compile(d,w,policy,options);
    const original=previous.compile(d,w,"weighted",options);
    let board,reason="",last,dense,builds=0,reuses=0;
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const banks=new Map();
    function lookup(s){
      if(!board)return null;
      const key=s.pc*65536+(s.regs&65520);
      if(banks.has(key)){
        last=banks.get(key);reason=last.error||"";reuses++;
        return reason?null:last;
      }
      builds++;
      try{
        const spec=discover(board,s.pc,s.regs&65520);
        last={...spec,stages:spec.stages.map(u=>({...u,profiles:[]})),wires:w.length};
        reason="";
      }catch(e){
        if(!(e instanceof Refusal))throw e;
        reason=e.message;last={error:reason};
      }
      if(banks.size>=4)banks.delete(banks.keys().next().value);
      banks.set(key,last);
      return reason?null:last;
    }
    function certificate(states){
      const s=one(states),image=lookup(s);
      if(!image)throw new Refusal(reason);
      const {entry,regs,min,max,phase,stages}=image;
      return structuredClone({entry,regs,min,max,phase,stages:stages.map(({pc,digit,rows})=>({pc,digit,rows}))});
    }
    function model(states){
      const s=one(states),image=lookup(s);
      if(!image)throw new Refusal(reason);
      return prepareQuery(image,s);
    }
    function fallback(states,n,round){
      const q=round?original.measure(states,n):original.run(states,n);
      q.work.refusal=reason;
      return q;
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      if(!board){
        if(wide)throw new Refusal(reason);
        return fallback(states,n,round);
      }
      const s=one(states),image=lookup(s);
      if(!image){
        if(wide)throw new Refusal(reason);
        return fallback([s],n,round);
      }
      const m=prepareQuery(image,s),target=BigInt(n),stop=m.stop;
      let {rounds,probes,width}=round?
        {rounds:stop===null?target:smaller(target,stop-1n),probes:0,width:0n}:m.invert(target);
      const q=m.evaluate(rounds,true);
      const folded=q.elapsed;
      let partial=0n,steps=0n;
      const left=round?(target>rounds?BigInt(image.max):0n):target-q.elapsed;
      if(left){
        dense??=direct.compile(d,w,"dense");
        const tail=dense.run(q.states,Number(smaller(BigInt(image.max),left)));
        steps=BigInt(tail.elapsed);
        q.elapsed+=steps;
        for(let j=0;j<w.length;j++)q.counts[j]+=BigInt(tail.counts[j]);
        q.hits=tail.hits;q.states=tail.states;
        if(!((tail.states[0].pc^s.pc)&board.mask))rounds++;
        else partial=steps;
        if(!tail.hits[0]&&(round||steps!==left||!partial))throw Error("invalid suffix");
      }
      const unit=wide?x=>x:Number;
      const stages=image.stages.length;
      const work={mode:"cascade",stages,rows:16*stages,probes,bracket:unit(width),rounds:unit(rounds),
        steps:unit(steps),folded:unit(folded),partial:unit(partial),compiled:unit(0n),
        cuts:0,replays:0,groups:1,switches:0};
      return {states:q.states,hits:q.hits,counts:q.counts.map(unit),elapsed:unit(q.elapsed),work};
    }
    function info(){
      return {reason,builds,reuses,banks:banks.size,stages:last?.stages?.length||0,
        min:last?.min,max:last?.max};
    }
    function bounds(states){
      const {rate,degree,low,high,stop,chain}=model(states);
      return {rate,degree,low,high,firstPublicRound:stop,width:(high-low+rate-1n)/rate,
        local:chain.map(u=>({digit:u.digit,transient:u.mu,period:Number(u.period),events:Number(u.flow),clocks:Number(u.weight)}))};
    }
    return {run:(s,t)=>query(s,t,false,false),measure:(s,n)=>query(s,n,true,false),
      runBig:(s,t)=>query(s,t,false,true),measureBig:(s,n)=>query(s,n,true,true),
      orbit:s=>model(s).orbit(),bounds,certificate,info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Cascade;
