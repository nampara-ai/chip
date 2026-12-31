"use strict";
const Context=(()=>{
  const modules=typeof module!=="undefined";
  const previous=modules?require("../../feedback/web/feedback.js"):Feedback;
  const direct=modules?require("../../dispatch/web/compiler.js"):ID4;
  const ranks=modules?require("../web/rank.js"):Rank;
  const chooser=modules?require("./model.js"):Predictor;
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
  const smaller=(a,b)=>a<b?a:b;
  const greater=(a,b)=>a>b?a:b;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function tables(board,entry,regs){
    let pc=entry,contexts=[Array(16).fill(-1)],owners=0,total=0,peak=1;
    const stages=[];
    for(;;){
      const digit=firstDigit(board,pc);
      if(owners&(1<<digit))reject("revisited owner");
      owners|=1<<digit;
      total+=16*contexts.length;
      peak=Math.max(peak,contexts.length);
      if(total>4096||total*board.wires.length>524288)reject("table budget");
      let exit=null;
      const rows=[],next=[],ids=new Map();
      for(const prior of contexts){
        for(let u=0;u<16;u++){
          const out=prior.slice();
          out[digit]=u;
          const r=trace(board,entry,pc,owners,regs,out);
          r.next=out[digit];r.out=out;r.context=-1;
          if(r.more){
            if(exit===null)exit=r.exit;
            if((exit^r.exit)&board.mask)reject("split continuation");
            const key=out.join(",");
            if(!ids.has(key)){
              if(next.length===32)reject("handoff budget");
              ids.set(key,next.length);
              next.push(out);
            }
            r.context=ids.get(key);
          }
          rows.push(r);
        }
      }
      stages.push({pc,digits:[digit],contexts,rows});
      if(exit===null)break;
      contexts=next;pc=exit;
    }
    return {...finish(board,entry,regs,stages,"context"),peak};
  }
  function grammar(image){
    const stages=image.stages;
    let made=0;
    const empty={clocks:0n,rounds:0n,trailing:0n,delta:0,reg:0,keep:15,flags:0,out:[],
      first:null,counts:[],parts:[],height:0};
    function atom(r){
      made++;
      return {clocks:BigInt(r.cost),rounds:r.more?0n:1n,trailing:r.more?BigInt(r.cost):0n,
        delta:r.delta,reg:r.reg,keep:r.keep,flags:r.flags,out:r.out,first:r.hit?1n:null,
        counts:r.counts.map(BigInt),parts:null,height:0};
    }
    function pair(a,b){
      if(!a.clocks)return b;
      if(!b.clocks)return a;
      made++;
      const out=b.out.slice(),counts=a.counts.slice();
      for(let i=0;i<16;i++)if(out[i]<0)out[i]=a.out[i];
      for(let i=0;i<counts.length;i++)counts[i]+=b.counts[i];
      return {clocks:a.clocks+b.clocks,rounds:a.rounds+b.rounds,
        trailing:b.rounds?b.trailing:a.trailing+b.clocks,delta:(a.delta+b.delta)&255,
        reg:b.reg,keep:a.keep&b.keep,flags:(a.flags&b.keep)|b.flags,out,counts,
        first:a.first??(b.first===null?null:a.rounds+b.first),parts:[a,b],height:1+Math.max(a.height,b.height)};
    }
    function combine(parts,l=0,r=parts.length){
      if(l>=r)return empty;
      if(l+1===r)return parts[l];
      const mid=(l+r)>>1;
      return pair(combine(parts,l,mid),combine(parts,mid,r));
    }
    const waits=[];
    function climb(v,limit){
      const parts=[];
      let context=0;
      for(let i=0;i<limit;i++){
        const u=v[stages[i].digits[0]],a=waits[i](16*context+u);
        parts.push(a.head);
        if(a.cycle)return {head:combine(parts),cycle:a.cycle,owner:a.owner};
        context=a.context;
      }
      return {head:combine(parts),context};
    }
    for(let i=0;i<stages.length;i++){
      const rows=stages[i].rows,n=rows.length;
      const segments=new Array(n),cache=new Array(n),restarts=new Map();
      function step(j){
        if(segments[j])return segments[j];
        const r=rows[j],leaf=atom(r);
        const a={head:leaf,context:r.context};
        if(!r.more){
          let key="";
          for(let k=0;k<i;k++)key+=String.fromCharCode(r.out[stages[k].digits[0]]);
          let prior=restarts.get(key);
          if(!prior){
            prior=climb(r.out,i);
            restarts.set(key,prior);
          }
          a.head=pair(leaf,prior.head);
          if(prior.cycle){a.cycle=prior.cycle;a.owner=prior.owner}
          else a.follow=16*prior.context+r.next;
        }
        a.blocks=[a.head];
        return segments[j]=a;
      }
      function span(seq,l,r){
        if(l===r)return empty;
        const size=r-l,idx=31-Math.clz32(size),aligned=(1<<idx)===size,first=segments[seq[l]];
        if(aligned&&first.blocks[idx])return first.blocks[idx];
        const mid=(l+r)>>1,word=pair(span(seq,l,mid),span(seq,mid,r));
        if(aligned)first.blocks[idx]=word;
        return word;
      }
      waits.push(start=>{
        if(cache[start])return cache[start];
        const path=[],seen=new Map();
        let j=start;
        while(!seen.has(j)){
          seen.set(j,path.length);path.push(j);
          const a=step(j);
          if(a.follow===undefined){
            const head=span(path,0,path.length);
            return cache[start]=a.cycle?{head,cycle:a.cycle,owner:a.owner}:{head,context:a.context};
          }
          j=a.follow;
        }
        const k=seen.get(j);
        return cache[start]={head:span(path,0,k),cycle:span(path,k,path.length),owner:i};
      });
    }
    image.path=v=>climb(v,stages.length);
    image.allocated=()=>made;
  }
  function words(image,s){
    if(image.cached&&image.cached.ram.every((v,i)=>s.ram[i]===v))return image.cached;
    if(!image.path)grammar(image);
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
    const work={mode:"context",method:"context",contexts:image.peak,stages:image.stages.length,rows:image.total,probes:0,
      inspected,skips:unit(skips),rounds:unit(rounds),steps:unit(steps),folded:unit(elapsed-steps),partial:unit(partial),
      compiled:unit(0n),cuts:0,replays:0,groups:1,switches:0};
    return {states:[state],elapsed:unit(elapsed),counts:counts.map(unit),hits,work};
  }
  function describe(image,s,kind){
    const {head,cycle,owner,first}=words(image,s),method="context";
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
        headClocks:head.clocks,headRounds:head.rounds,owner,nodes:memo.size,height:Math.max(head.height,cycle.height),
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
  function compile(devices,wires,policy="auto",options={}){
    const [d,w]=records(devices,wires);
    if(!["auto","compiled","rank","context","dense"].includes(policy))return previous.compile(d,w,policy,options);
    const dense=direct.compile(d,w,"dense");
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    const banks=new Map();
    let board,reason="",last=null,builds=0,reuses=0,old,report,calls=0;
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const pick=board?chooser.create(board,uses):null;
    const legacy=()=>old??=previous.compile(d,w,"auto",{uses});
    const key=s=>s.pc*65536+(s.regs&65520);
    const scalar=(s,n)=>dense.run([s],n);
    function lookup(s){
      if(!board)return null;
      const k=key(s);
      if(banks.has(k)){
        last=banks.get(k);reuses++;
        reason=last.error||"";
        return reason?null:last;
      }
      builds++;
      try{
        last=tables(board,s.pc,s.regs&65520);
        if(last.peak===1&&policy!=="context"){
          last.rank=ranks.prepare({...last,method:"renewal"},w.length);
          if(last.rank)last.method="rank";
        }
        if(policy==="rank"&&!last.rank)reject("rank proof unavailable");
        reason="";
      }catch(e){
        if(!(e instanceof Refusal||e instanceof Expand))throw e;
        reason=e instanceof Expand?"untraced RAM dependency":e.message;
        last={error:reason};
      }
      if(banks.size>=2)banks.delete(banks.keys().next().value);
      banks.set(k,last);
      return reason?null:last;
    }
    function proof(states,kind){
      if(!board)throw new Refusal(reason);
      const s=one(states),image=lookup(s);
      if(!image){
        if(policy==="context"||policy==="rank"||kind==="rankInfo")throw new Refusal(reason);
        try{return legacy()[kind]([s])}
        catch(e){if(e instanceof previous.Refusal)throw new Refusal(reason);throw e}
      }
      const {entry,regs,min,max,phase,method,total,stages,peak}=image;
      if(kind==="certificate")return structuredClone({entry,regs,min,max,phase,method,total,stages,peak});
      if(kind==="rankInfo"){
        if(!image.rank)throw new Refusal("rank proof unavailable");
        return image.rank.info(s);
      }
      return {...describe(image,s,kind),method};
    }
    function measured(s,n){
      let state=s,elapsed=0,rounds=0,partial=0,hits=[0n],cuts=0;
      const counts=w.map(()=>0);
      while(rounds<n&&!hits[0]&&!cuts){
        const q=scalar(state,1);
        state=q.states[0];elapsed++;partial++;hits=q.hits;
        for(let j=0;j<w.length;j++)counts[j]+=q.counts[j];
        if(!((state.pc^s.pc)&board.mask)){rounds++;partial=0}
        else if(partial===block)cuts=1;
      }
      return {states:[state],elapsed,hits,counts,work:{mode:"dense",steps:elapsed,folded:0,compiled:0,
        partial,rounds,cuts,replays:0,groups:1,switches:0}};
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      const s=board?one(states):null,k=s?key(s):null,ready=banks.has(k);
      const forced=policy==="context"||policy==="rank";
      if(policy==="dense"&&(wide||!board))throw new Refusal("dense requires one ordinary device");
      let decision;
      if(!board)decision={decision:"fallback",reason};
      else if(policy==="dense")decision={decision:"dense",reason:"forced"};
      else if(wide)decision={decision:"compiled",reason:"wide"};
      else if(policy!=="auto")decision={decision:"compiled",reason:"forced"};
      else decision=pick.decide(s,k,n,round,ready);
      let q;
      if(policy==="auto"&&board?.publish&&!round&&!wide&&!ready&&decision.decision==="compiled"){
        const probe=scalar(s,Math.min(n,block));
        decision.probeSteps=probe.elapsed;
        if(probe.hits[0]||probe.elapsed===n){
          q=probe;
          decision={...decision,decision:"dense",reason:"preview",probeSteps:0};
        }
      }
      if(decision.decision==="dense"){
        q??=round?measured(s,n):scalar(s,n);
        q.work.compiled=0;
      }else{
        const image=s?lookup(s):null;
        if(!image){
          if(forced)throw new Refusal(reason);
          decision={...decision,decision:"fallback",reason};
          try{q=legacy()[(round?"measure":"run")+(wide?"Big":"")](s?[s]:states,n)}
          catch(e){if(e instanceof previous.Refusal)throw new Refusal(reason);throw e}
        }else{
          const unit=wide?x=>x:Number,t=BigInt(n);
          q=image.rank?image.rank.query(s,t,round,unit,scalar):readWord(image,s,t,round,unit,scalar);
        }
      }
      calls++;
      if(pick&&policy==="auto"&&!wide)pick.record(k,n,round,q,decision);
      report={...decision,call:calls,ready};
      q.work.selection={...report};
      return q;
    }
    function info(){
      return {policy,reason,builds,reuses,calls,banks:banks.size,method:last?.method,contexts:last?.peak||0,
        stages:last?.stages?.length||0,rows:last?.total||0,nodes:last?.allocated?.()||0,
        selection:report&&{...report}};
    }
    return {run:(s,t)=>query(s,t,false,false),measure:(s,n)=>query(s,n,true,false),
      runBig:(s,t)=>query(s,t,false,true),measureBig:(s,n)=>query(s,n,true,true),
      certificate:s=>proof(s,"certificate"),bounds:s=>proof(s,"bounds"),orbit:s=>proof(s,"orbit"),
      rankInfo:s=>proof(s,"rankInfo"),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Context;
