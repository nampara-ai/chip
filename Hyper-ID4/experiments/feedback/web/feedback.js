"use strict";
const Feedback=(()=>{
  const modules=typeof module!=="undefined";
  const previous=modules?require("../../cascade/web/cascade.js"):Cascade;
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

  class Expand{
    constructor(digit){this.digit=digit}
  }
  function requireDigit(ram,i){
    if(ram[i]<0)throw new Expand(i);
    return ram[i];
  }
  function observe(board,pc,after,regs,regKnown,flags,known,ram,counts){
    let fired=0n;
    next:for(const w of board.checks[pc]){
      if(((after^w.pv)&w.pm)||((regs^w.rv)&w.rm&regKnown)||((flags^w.fv)&w.fm&known))continue;
      if((w.rm&~regKnown)||(w.fm&~known))reject("incoming scratch observation");
      for(const [i,m,v] of w.ram)if(m&&((requireDigit(ram,i)^v)&m))continue next;
      fired|=w.bit;
    }
    if(!fired)return false;
    const changes=new Map();
    for(let j=0;j<board.wires.length;j++){
      const w=board.wires[j];
      if(!(fired&w.trigger))continue;
      counts[j]++;
      if(w.mode!=="set"&&!((w.scale|w.bias)&15))continue;
      const x=w.digit;
      if(!changes.has(x))changes.set(x,[requireDigit(ram,x),0,0]);
      let value=0;
      if(w.scale&15){
        if(w.field==="reg"){
          if(!w.index&&!(regKnown&15))reject("incoming register payload");
          value=(regs>>>(4*w.index))&15;
        }else if(w.field==="flags"){
          if(known!==15)reject("incoming flag payload");
          value=flags;
        }else if(w.field==="ram")value=requireDigit(ram,w.index);
        else value=(after>>>(4*w.index))&15;
      }
      const y=(value*w.scale+w.bias)&15,c=changes.get(x);
      if(w.mode==="set")c[0]=y;
      else if(w.mode==="xor")c[1]^=y;
      else c[2]+=y;
    }
    for(const [x,c] of changes)ram[x]=((c[0]^c[1])+c[2])&15;
    return !!(fired&board.publish);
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
  function trace(board,entry,start,domain,constants,ram){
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

      else if(k===11)result(0,requireDigit(ram,x));
      else if(k===12){
        requireDigit(ram,x);
        ram[x]=read(0);
      }else if(k>=13){
        const bit=k===13?1:k===14?2:0;
        if(bit&&!(known&bit))reject("incoming flag dependency");
        if(!bit||(f&bit))pc=(before+(x^8)-8)&255;
      }

      if(board.checks[before].length&&observe(board,before,pc,r,valid,f,known,ram,counts))hit=true;
      const next=board.bytes[pc],back=!((pc^entry)&board.mask);
      if(back||((next>>4)===11&&!(domain&(1<<(next&15))))){
        if((r&65520)!==constants||valid!==65535){
          if(!back)throw new Expand(next&15);
          reject("unrestored parameters");
        }
        return {more:!back,cost:t,reg:r&15,flags:f,keep:15^known,counts,hit,
          delta:(pc-start)&255,exit:pc};
      }
    }
    reject("stage exceeds return bound");
  }
  function finish(board,entry,regs,stages,method){
    let min=0,max=0,total=0;
    for(let j=stages.length-1;j>=0;j--){
      const rows=stages[j].rows;
      max=Math.max(...rows.map(r=>r.cost+(r.more?max:0)));
      min=Math.min(...rows.map(r=>r.cost+(r.more?min:0)));
      total+=rows.length;
    }
    if(max>block)reject("round exceeds return bound");
    return {entry,regs,stages,min,max,phase:board.mask,wires:board.wires.length,total,method};
  }
  function pack(ram,digits){
    let v=0;
    for(let j=0;j<digits.length;j++)v|=ram[digits[j]]<<(4*j);
    return v;
  }
  function unpack(ram,digits,value){
    for(let j=0;j<digits.length;j++)ram[digits[j]]=(value>>>(4*j))&15;
  }
  function groups(board,entry,regs){
    let pc=entry,digits=[firstDigit(board,pc)],footprint=0;
    const stages=[];
    for(;;){
      if(digits.length>3)reject("group exceeds three digits");
      const domain=digits.reduce((m,i)=>m|(1<<i),0);
      const size=16**digits.length;
      if((footprint+size)*board.wires.length>1048576)reject("wire table budget");
      try{
        let next=null;
        const rows=Array.from({length:size},(_,u)=>{
          const ram=Array(16).fill(-1);
          unpack(ram,digits,u);
          const r=trace(board,entry,pc,domain,regs,ram);
          if(r.more){
            if(next!==null&&((r.exit^next)&board.mask))throw new Expand(board.bytes[r.exit]&15);
            next=r.exit;
          }
          r.next=pack(ram,digits);
          return r;
        });
        if(next!==null&&stages.some(t=>t.digits.includes(board.bytes[next]&15)))throw new Expand(board.bytes[next]&15);
        stages.push({pc,digits,rows});
        footprint+=size;
        if(next===null)break;
        pc=next;
        digits=[board.bytes[pc]&15];
      }catch(e){
        if(!(e instanceof Expand))throw e;
        const cut=stages.findIndex(t=>t.digits.includes(e.digit));
        if(cut<0){
          if(digits.includes(e.digit))reject("unresolved dependency");
          digits.push(e.digit);
        }else{
          pc=stages[cut].pc;
          const merged=stages.splice(cut);
          digits=merged.flatMap(t=>t.digits).concat(digits);
          for(const t of merged)footprint-=t.rows.length;
        }
      }
    }
    return finish(board,entry,regs,stages,"groups");
  }
  const smaller=(a,b)=>a<b?a:b;
  const greater=(a,b)=>a>b?a:b;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function earliest(a,b){
    return a===null?b:b===null?a:smaller(a,b);
  }
  function profile(stage,seed){
    const seen=Array(stage.rows.length).fill(-1),rows=[],cost=[0],events=[0],delta=[0],pulse=[];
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
        if(!active.has(j))active.set(j,Array(stage.rows.length+1).fill(0));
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
    return {digits:stage.digits,rows,cost,events,delta,links,start,period,mu,end,weight,flow,
      hit,split,select,last,pcCycle:BigInt(delta[end]-delta[mu])};
  }
  function prepareQuery(image,s){
    const chain=image.stages.map(st=>{
      const v=pack(s.ram,st.digits);
      if(st.seed!==v){st.cache=profile(st,v);st.seed=v}
      return st.cache;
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
          unpack(state.ram,u.digits,row.next);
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
  function renewal(board,entry,regs){
    const stages=[],ram=Array(16).fill(-1);
    let pc=entry;
    for(;;){
      const digit=firstDigit(board,pc);
      if(ram[digit]>=0)reject("repeated renewal owner");
      let handoff=null;
      const rows=Array.from({length:16},(_,u)=>{
        const out=ram.slice();
        out[digit]=u;
        const r=trace(board,entry,pc,1<<digit,regs,out);
        r.next=out[digit];r.out=out;
        if(r.more){
          if(handoff&&(((handoff.exit^r.exit)&board.mask)||out.some((v,j)=>v!==handoff.out[j])))
            reject("ambiguous handoff");
          handoff=r;
        }
        return r;
      });
      stages.push({pc,digits:[digit],rows});
      if(!handoff)break;
      for(let k=0;k<16;k++)ram[k]=handoff.out[k];
      pc=handoff.exit;
    }
    const image=finish(board,entry,regs,stages,"renewal");
    function atom(r){
      return {clocks:BigInt(r.cost),rounds:r.more?0n:1n,trailing:r.more?BigInt(r.cost):0n,
        delta:r.delta,reg:r.reg,keep:r.keep,flags:r.flags,out:r.out,first:r.hit?1n:null,
        counts:r.counts.map(BigInt),parts:null};
    }
    function join(parts){
      if(parts.length===1)return parts[0];
      const a={clocks:0n,rounds:0n,trailing:0n,delta:0,reg:0,keep:15,flags:0,
        out:Array(16).fill(-1),first:null,counts:Array(image.wires).fill(0n),parts};
      for(const b of parts){
        if(!b.clocks)continue;
        if(a.first===null&&b.first!==null)a.first=a.rounds+b.first;
        a.clocks+=b.clocks;a.rounds+=b.rounds;
        a.trailing=b.rounds?b.trailing:a.trailing+b.clocks;
        a.delta=(a.delta+b.delta)&255;
        a.reg=b.reg;
        a.flags=(a.flags&b.keep)|b.flags;
        a.keep&=b.keep;
        for(let j=0;j<16;j++)if(b.out[j]>=0)a.out[j]=b.out[j];
        for(let j=0;j<a.counts.length;j++)a.counts[j]+=b.counts[j];
      }
      return a;
    }
    const waits=[];
    function climb(v){
      return waits.map((table,i)=>table[v[stages[i].digits[0]]]);
    }
    function concatenate(parts){
      const k=parts.findIndex(w=>w.cycle);
      if(k<0)return join(parts);
      const {head,cycle,owner}=parts[k];
      return {head:join([...parts.slice(0,k),head]),cycle,owner};
    }
    for(let i=0;i<stages.length;i++){
      const st=stages[i],segments=st.rows.map(r=>{
        const leaf=atom(r);
        return r.more?leaf:concatenate([leaf,...climb(r.out)]);
      });
      waits.push(st.rows.map((_,u)=>{
        const parts=[],seen=Array(16).fill(-1);
        while(seen[u]<0){
          seen[u]=parts.length;
          const r=st.rows[u],w=segments[u];
          parts.push(w);
          if(r.more||w.cycle)return concatenate(parts);
          u=r.next;
        }
        return {head:join(parts.slice(0,seen[u])),cycle:join(parts.slice(seen[u])),owner:i};
      }));
    }
    return Object.assign(image,{path:v=>concatenate(climb(v))});
  }
  function words(image,s){
    if(image.cached&&image.cached.ram.every((v,i)=>s.ram[i]===v))return image.cached;
    const {head,cycle,owner}=image.path(s.ram);
    const first=head.first??(cycle.first===null?null:head.rounds+cycle.first);
    image.cached={ram:s.ram.slice(),head,cycle,owner,first};
    return image.cached;
  }
  function readWord(image,s,target,round,unit,scalar){
    const {head,cycle}=words(image,s),state={...s,ram:s.ram.slice()};
    const counts=Array(image.wires).fill(0n);
    let elapsed=0n,steps=0n,rounds=0n,partial=0n,hits=[0n],inspected=0,skips=0n;
    const weight=round?"rounds":"clocks";
    const left=()=>target-(round?rounds:elapsed);
    function apply(a,n=1n){
      if(!a.clocks||!n)return;
      elapsed+=n*a.clocks;rounds+=n*a.rounds;
      partial=a.rounds?a.trailing:partial+n*a.clocks;
      state.pc=(state.pc+Number(n&255n)*a.delta)&255;
      state.regs=(state.regs&65520)|a.reg;
      state.flags=(state.flags&a.keep)|a.flags;
      for(let j=0;j<16;j++)if(a.out[j]>=0)state.ram[j]=a.out[j];
      for(let j=0;j<counts.length;j++)counts[j]+=a.counts[j]*n;
    }
    function visit(a){
      inspected++;
      const t=left();
      if(a.first===null&&(a[weight]<t||(a[weight]===t&&(!round||!a.trailing)))){
        apply(a);
        return !left();
      }
      if(a.parts){
        for(const b of a.parts)if(visit(b))return true;
        return false;
      }
      const q=scalar(state,Number(round?a.clocks:smaller(t,a.clocks)));
      steps=BigInt(q.elapsed);
      elapsed+=steps;hits=q.hits;
      Object.assign(state,q.states[0]);
      for(let j=0;j<counts.length;j++)counts[j]+=BigInt(q.counts[j]);
      if(!((state.pc^image.entry)&image.phase)){rounds++;partial=0n}
      else partial+=steps;
      if(!hits[0]&&left())throw Error("unresolved stop");
      return true;
    }
    if(target&&!visit(head)){
      if(cycle.first===null){
        skips=(left()-1n)/cycle[weight];
        apply(cycle,skips);
      }
      if(!visit(cycle))throw Error("incomplete word");
    }
    if(!hits[0]&&left())throw Error("missed target");
    const work={mode:"feedback",method:image.method,stages:image.stages.length,rows:image.total,probes:0,
      inspected,skips:unit(skips),rounds:unit(rounds),steps:unit(steps),folded:unit(elapsed-steps),partial:unit(partial),
      compiled:unit(0n),cuts:0,replays:0,groups:1,switches:0};
    return {states:[state],elapsed:unit(elapsed),counts:counts.map(unit),hits,work};
  }
  function describe(image,s,kind){
    const {head,cycle,owner,first}=words(image,s),method=image.method;
    if(kind==="bounds"){
      const degree=cycle.rounds,rate=cycle.clocks,memo=new Map();
      function scan(a){
        if(memo.has(a))return memo.get(a);
        let lo=null,hi=null;
        if(!a.parts){
          if(a.rounds)lo=hi=a.clocks*degree-rate;
        }else{
          let offset=0n;
          for(const b of a.parts){
            const p=scan(b);
            if(p.lo!==null){
              lo=lo===null?offset+p.lo:smaller(lo,offset+p.lo);
              hi=hi===null?offset+p.hi:greater(hi,offset+p.hi);
            }
            offset+=b.clocks*degree-b.rounds*rate;
          }
        }
        const r={lo,hi};
        memo.set(a,r);
        return r;
      }
      const a=scan(head),b=scan(cycle),shift=head.clocks*degree-head.rounds*rate;
      const low=smaller(smaller(0n,a.lo??0n),shift+b.lo);
      const high=greater(greater(0n,a.hi??0n),shift+b.hi);
      return {method,rate,degree,low,high,width:(high-low+rate-1n)/rate,firstPublicRound:first,
        headClocks:head.clocks,headRounds:head.rounds,owner,nodes:memo.size,
        edges:[...memo.keys()].reduce((n,p)=>n+(p.parts?.length||0),0)};
    }
    if(first!==null)return {method,firstPublicRound:first};
    const ramPeriod=cycle.rounds,pcFactor=256n/gcd(256n,BigInt(cycle.delta)),period=ramPeriod*pcFactor;
    const at=n=>readWord(image,s,n,true,x=>x,()=>{throw Error("nonintegral boundary")});
    function repeats(n){
      const l=at(n).states[0],r=at(n+period).states[0];
      return l.pc===r.pc&&l.regs===r.regs&&l.flags===r.flags&&l.ram.every((v,i)=>r.ram[i]===v);
    }
    let lo=0n,hi=head.rounds+ramPeriod+1n;
    if(!repeats(hi))throw Error("open return cycle");
    while(lo<hi){
      const mid=(lo+hi)/2n;
      if(repeats(mid))hi=mid;else lo=mid+1n;
    }
    return {method,firstPublicRound:null,ramPeriod,pcFactor,period,prefix:lo,prefixClocks:at(lo).elapsed,
      clocks:cycle.clocks*pcFactor,counts:cycle.counts.map(n=>n*pcFactor)};
  }
  function discover(board,entry,regs){
    let message;
    try{
      const wide=renewal(board,entry,regs);
      if(wide.stages.length>3)return wide;
    }catch(e){
      if(e instanceof Refusal)message=e.message;
      else if(e instanceof Expand)message="unknown digit at handoff";
      else throw e;
    }
    try{return groups(board,entry,regs)}
    catch(e){
      if(!(e instanceof Refusal)||!message)throw e;
      reject(message+" / "+e.message);
    }
  }
  function compile(devices,wires,policy="auto",options={}){
    const [d,w]=records(devices,wires);
    if(policy!=="auto"&&policy!=="feedback")return previous.compile(d,w,policy,options);
    const base=previous.compile(d,w,"auto",options),banks=new Map();
    let board,reason="",last,builds=0,reuses=0,dense;
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    function lookup(s){
      if(!board)return null;
      const key=s.pc*65536+(s.regs&65520);
      if(banks.has(key)){
        last=banks.get(key);reason=last.error||"";reuses++;
        return reason?null:last;
      }
      builds++;
      try{
        try{
          base.bounds([s]);
          last={method:"cascade"};
        }catch(e){
          if(!(e instanceof previous.Refusal))throw e;
          last=discover(board,s.pc,s.regs&65520);
        }
        reason="";
      }catch(e){
        if(!(e instanceof Refusal))throw e;
        reason=e.message;last={error:reason};
      }
      if(banks.size>=2)banks.delete(banks.keys().next().value);
      banks.set(key,last);
      return reason?null:last;
    }
    function proof(states,kind){
      if(!board)throw new Refusal(reason);
      const s=one(states),image=lookup(s);
      if(!image)throw new Refusal(reason);
      if(image.method==="cascade")return {...base[kind]([s]),method:"cascade"};
      if(kind==="certificate"){
        const {entry,regs,min,max,phase,stages,method,total}=image;
        return structuredClone({entry,regs,min,max,phase,method,total,
          stages:stages.map(({pc,digits,rows})=>({pc,digits,rows}))});
      }
      if(image.method==="renewal")return describe(image,s,kind);
      const m=prepareQuery(image,s);
      if(kind==="orbit")return {...m.orbit(),method:image.method};
      const {rate,degree,low,high,stop,chain}=m;
      return {method:image.method,rate,degree,low,high,firstPublicRound:stop,width:(high-low+rate-1n)/rate,
        local:chain.map(u=>({digits:u.digits.slice(),transient:u.mu,period:Number(u.period),events:Number(u.flow),clocks:Number(u.weight)}))};
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      const s=board?one(states):null,image=s?lookup(s):null;
      if(!image||image.method==="cascade"){
        if(!image&&wide)throw new Refusal(reason);
        const q=base[(round?"measure":"run")+(wide?"Big":"")](s?[s]:states,n);
        if(!image)q.work.feedbackRefusal=reason;
        return q;
      }
      const target=BigInt(n),unit=wide?x=>x:Number;
      const scalar=(state,steps)=>(dense??=direct.compile(d,w,"dense")).run([state],steps);
      if(image.method==="renewal")return readWord(image,s,target,round,unit,scalar);
      const m=prepareQuery(image,s),stop=m.stop;
      let {rounds,probes,width}=round?
        {rounds:stop===null?target:smaller(target,stop-1n),probes:0,width:0n}:m.invert(target);
      const q=m.evaluate(rounds,true),folded=q.elapsed;
      let partial=0n,steps=0n;
      const left=round?(target>rounds?BigInt(image.max):0n):target-q.elapsed;
      if(left){
        const tail=scalar(q.states[0],Number(smaller(BigInt(image.max),left)));
        steps=BigInt(tail.elapsed);
        q.elapsed+=steps;
        for(let j=0;j<w.length;j++)q.counts[j]+=BigInt(tail.counts[j]);
        q.hits=tail.hits;q.states=tail.states;
        if(!((tail.states[0].pc^s.pc)&board.mask))rounds++;
        else partial=steps;
        if(!tail.hits[0]&&(round||steps!==left||!partial))throw Error("invalid suffix");
      }
      const work={mode:"feedback",method:image.method,stages:image.stages.length,rows:image.total,probes,
        bracket:unit(width),rounds:unit(rounds),steps:unit(steps),folded:unit(folded),partial:unit(partial),
        compiled:unit(0n),cuts:0,replays:0,groups:1,switches:0};
      return {states:q.states,hits:q.hits,counts:q.counts.map(unit),elapsed:unit(q.elapsed),work};
    }
    function info(){
      return {reason,builds,reuses,banks:banks.size,method:last?.method,stages:last?.stages?.length||0,
        min:last?.min,max:last?.max,rows:last?.total||0};
    }
    return {run:(s,t)=>query(s,t,false,false),measure:(s,n)=>query(s,n,true,false),
      runBig:(s,t)=>query(s,t,false,true),measureBig:(s,n)=>query(s,n,true,true),
      orbit:s=>proof(s,"orbit"),bounds:s=>proof(s,"bounds"),certificate:s=>proof(s,"certificate"),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Feedback;
