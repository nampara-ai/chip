"use strict";
const Weighted=(()=>{
  const standalone=typeof module==="undefined";
  const prior=standalone?Projection:require("../../projection/web/projection.js");
  const original=standalone?ID4:require("../../dispatch/web/compiler.js");
  const stride=21,upper=2**48,block=256,mask64=(1n<<64n)-1n;
  const number=(x,lo,hi)=>{
    if(!Number.isSafeInteger(x)||x<lo||x>hi)throw RangeError("integer out of range");
    return x;
  };
  function list(a,lo,hi){
    if(!Array.isArray(a)||a.length<lo||a.length>hi)throw TypeError("invalid array");
    for(let i=0;i<a.length;i++)if(!(i in a))throw TypeError("missing field");
    return a;
  }
  function mask(x){
    if(typeof x!=="bigint"||x<0n||x>mask64)throw RangeError("invalid bit mask");
    return x;
  }
  function predicate(w,bit){
    const fields=[];
    let reads=0;
    function field(i,m,v){
      if(!m)return;
      reads|=1<<i;
      fields.push(i,m,v&m);
    }
    for(const key of Object.keys(w))if(!["op","pc","regs","flags","ram"].includes(key))throw TypeError("unknown condition");
    function pair(k,max){
      const [m,v]=list(w[k]===undefined?[0,0]:w[k],2,2);
      return [number(m,0,max),number(v,0,k==="flags"?255:max)&m];
    }
    const [om,ov]=pair("op",255),[pm,pv]=pair("pc",255);
    const [rm,rv]=pair("regs",65535),[fm,fv]=pair("flags",15);
    for(let j=0;j<4;j++)field(j,(rm>>>(4*j))&15,rv>>>(4*j));
    field(4,fm,fv);
    for(const part of list(w.ram===undefined?[]:w.ram,0,256)){
      const [i,m,v]=list(part,3,3);
      field(5+number(i,0,15),number(m,0,15),number(v,0,15));
    }
    return {bit:1n<<BigInt(bit),om,ov,pm,pv,reads,fields};
  }
  function payload(w,k,n){
    const source=number(w.source,0,n-1),target=number(w.target,0,n-1);
    const kind=["reg","ram","flags","pc"].indexOf(w.field);
    const op=["set","xor","add"].indexOf(w.mode);
    if(op<0||kind<0||mask(w.trigger)===0n)throw RangeError("invalid wire");
    const index=number(w.index,0,[3,15,0,1][kind]);
    const read=kind===3?-1:kind===2?4:kind===1?5+index:index;
    const write=5+number(w.digit,0,15);
    return {k,source,target,read,write,offset:stride*target+write,shift:index*4,
      op,trigger:w.trigger,scale:number(w.scale,-128,127),bias:number(w.bias,-128,127)};
  }
  function instruction(op,tests){
    const k=op>>4,x=op&15,a=x>>2,b=x&3;
    let reads=0,writes=0;
    if(k>=1&&k<=8){
      reads=(1<<a)|(k<6?1<<b:0)|(k>=3?16:0);writes=(1<<a)|16;
    }else if(k===9)writes=1;
    else if(k===10){reads=1<<b;writes=1<<a}
    else if(k===11){reads=(1<<(x+5))|16;writes=17}
    else if(k===12){reads=1;writes=1<<(x+5)}
    else if(k===13||k===14)reads=16;
    const matches=tests.filter(t=>(op&t.om)===t.ov);
    return {k,x,a,b,delta:(x^8)-8,reads,writes,matches,
      post:matches.reduce((m,t)=>m|t.reads,0)};
  }
  function lower(devices,wires){
    const n=list(devices,1,65536).length;
    const edges=list(wires,0,1048576).map((w,i)=>payload(w,i,n));
    edges.sort((a,b)=>a.op-b.op||a.k-b.k);
    const select=devices.map(d=>mask(d.publish)),absolute=new Set();
    for(const w of edges){
      select[w.source]|=w.trigger;
      if(w.read<0)absolute.add(w.source);
    }
    const units=devices.map((d,i)=>{
      const tests=list(d.watches,0,64).map(predicate).filter(t=>t.bit&select[i]);
      const bytes=new Uint8Array(256),lut=[],program=[];
      const rom=list(d.rom,1,256);
      for(let j=0;j<rom.length;j++)bytes[j]=number(rom[j],0,255);
      let cycle=256;
      if(!absolute.has(i)&&!tests.some(w=>w.pm)){
        for(let l=1;l<256;l*=2){
          if(bytes.every((x,j)=>x===bytes[j&(l-1)])){cycle=l;break}
        }
      }
      for(let j=0;j<cycle;j++){
        const op=bytes[j];
        program.push(lut[op]??=instruction(op,tests));
      }
      return {program,tests:tests.length,phase:cycle-1,publish:d.publish};
    });
    return {units,n,edges,m:edges.length};
  }
  function load(board,states){
    const {n,m}=board;
    const v=new Uint8Array(n*stride),pc=new Uint8Array(n);
    list(states,n,n);
    for(let i=0;i<n;i++){
      const o=i*stride,s=states[i];
      pc[i]=number(s.pc,0,255);
      const regs=number(s.regs,0,65535);
      for(let j=0;j<4;j++)v[o+j]=(regs>>>(4*j))&15;
      v[o+4]=number(s.flags,0,15);
      list(s.ram,16,16);
      for(let j=0;j<16;j++)v[o+5+j]=number(s.ram[j],0,15);
    }
    return {v,pc,counts:Array(m).fill(0),hits:Array(n).fill(0n),read:new Uint32Array(n),
      write:new Uint32Array(n),data:new Int16Array(m)};
  }
  function unload(c){
    return Array.from(c.pc,(pc,i)=>{
      const o=i*stride,v=c.v;
      return {pc,regs:v[o]|v[o+1]<<4|v[o+2]<<8|v[o+3]<<12,flags:v[o+4],
        ram:Array.from(v.subarray(o+5,o+stride))};
    });
  }
  function bind(board){
    const {n,units,edges}=board;
    return function execute(c,phase,cap){
      const {pc,v,read,write,hits,data,counts}=c;
      read.fill(0);write.fill(0);
      for(let t=1;t<=cap;t++){
        let any=false,stop=false;
        for(let i=0;i<n;i++){
          const u=units[i],here=pc[i],op=u.program[here&u.phase];
          const o=i*stride,x=op.x,a=v[o+op.a],b=v[o+op.b];
          read[i]|=op.reads&~write[i];
          write[i]|=op.writes;
          let f=v[o+4],r=-1,to=op.a;
          pc[i]=here+1;
          switch(op.k){
            case 1:case 2:{
              const y=op.k===2?15^b:b;
              r=a+y+(op.k===2?1:0);
              f=(~(a^y)&(a^r)&8)|((r>>>3)&2);break;
            }
            case 3:r=a&b;break;
            case 4:r=a|b;break;
            case 5:r=a^b;break;
            case 6:r=a^15;break;
            case 7:r=a<<1;f=(f&8)|((a>>2)&2);break;
            case 8:r=a>>1;f=(f&8)|((a&1)<<1);break;
            case 9:v[o]=x;break;
            case 10:v[o+op.a]=b;break;
            case 11:r=v[o+5+x];to=0;break;
            case 12:v[o+5+x]=v[o];break;
            case 13:if(f&1)pc[i]=here+op.delta;break;
            case 14:if(f&2)pc[i]=here+op.delta;break;
            case 15:pc[i]=here+op.delta;break;
          }
          if(r>=0){
            r&=15;
            v[o+to]=r;
            v[o+4]=(f&10)|((r&8)>>1)|Number(r===0);
          }
          let h=0n;
          if(op.matches.length){
            read[i]|=op.post&~write[i];
            scan:for(const w of op.matches){
              if((pc[i]&w.pm)!==w.pv)continue;
              const z=w.fields;
              for(let j=0;j<z.length;j+=3)if((v[o+z[j]]&z[j+1])!==z[j+2])continue scan;
              h|=w.bit;
            }
          }
          hits[i]=h;
          if(h){any=true;if(h&u.publish)stop=true}
        }
        if(any){
          for(let j=0;j<edges.length;j++){
            const w=edges[j],i=w.source;
            if(!(hits[i]&w.trigger)){data[j]=-1;continue}
            counts[w.k]++;
            if(w.read>=0)read[i]|=(1<<w.read)&~write[i];
            const base=w.read<0?(pc[i]>>>w.shift)&15:v[stride*i+w.read];
            data[j]=(base*w.scale+w.bias)&15;
          }
          for(let j=0;j<edges.length;j++)if(data[j]>=0){
            const w=edges[j],i=w.target,b=1<<w.write;
            if(w.op)read[i]|=b&~write[i];
            write[i]|=b;
            const old=v[w.offset],y=data[j];
            v[w.offset]=w.op===0?y:w.op===1?y^old:(y+old)&15;
          }
        }
        if(stop){for(let i=0;i<n;i++)hits[i]&=units[i].publish;return -t}
        if((pc[0]&units[0].phase)===phase)return t;
      }
      return cap;
    };
  }
  function entry(c){
    return {v:c.v.slice(),pc:c.pc.slice(),counts:c.counts.slice()};
  }
  function advancePhase(board,pc,old){
    return Array.from(pc,(v,i)=>(v-old[i])&255);
  }
  function gather(bits,v){
    const out=[];
    for(let i=0;i<bits.length;i++){
      let b=bits[i];
      while(b){
        const k=i*stride+31-Math.clz32(b&-b);
        out.push(k*16+v[k]);b&=b-1;
      }
    }
    return out;
  }
  function materialize(board,c,before,dt){
    return {clocks:dt,rounds:1,level:0,pc:before.pc,delta:advancePhase(board,c.pc,before.pc),
      need:gather(c.read,before.v),put:gather(c.write,c.v),
      counts:c.counts.map((v,i)=>v-before.counts[i])};
  }
  function compose(a,b){
    const need=[],put=[];
    let l=0,p=0;
    for(const v of b.need){
      const k=v>>4;
      while(p<a.put.length&&(a.put[p]>>4)<k)p++;
      if(p<a.put.length&&(a.put[p]>>4)===k){
        if(a.put[p]!==v)throw Error("inconsistent write");
        continue;
      }
      while(l<a.need.length&&(a.need[l]>>4)<k)need.push(a.need[l++]);
      if(l<a.need.length&&(a.need[l]>>4)===k){
        if(a.need[l++]!==v)throw Error("inconsistent input");
      }
      need.push(v);
    }
    while(l<a.need.length)need.push(a.need[l++]);
    p=0;
    for(const v of b.put){
      const k=v>>4;
      while(p<a.put.length&&(a.put[p]>>4)<k)put.push(a.put[p++]);
      if(p<a.put.length&&(a.put[p]>>4)===k)p++;
      put.push(v);
    }
    while(p<a.put.length)put.push(a.put[p++]);
    return {clocks:a.clocks+b.clocks,rounds:a.rounds+b.rounds,level:a.level+1,
      pc:a.pc,delta:a.delta.map((v,i)=>(v+b.delta[i])&255),
      need,put,counts:a.counts.map((v,i)=>v+b.counts[i])};
  }
  function apply(c,r){
    for(let i=0;i<r.delta.length;i++)c.pc[i]+=r.delta[i];
    for(const item of r.put)c.v[item>>4]=item&15;
    for(let i=0;i<r.counts.length;i++)c.counts[i]+=r.counts[i];
  }
  function index(board){
    const levels=[],phases=board.units.map(u=>u.phase);
    const maxPerLevel=Math.max(2,Math.min(128,Math.floor(16384/(board.n*stride+board.m+4))));
    let size=0,evictions=0;
    function encode(pc,fields,need,values){
      const compact=2*phases.length+fields.length<=13;
      let key=compact?0:"";
      for(let i=0;i<phases.length;i++){
        const v=pc[i]&phases[i];
        key=compact?key*256+v:key+String.fromCharCode(v);
      }
      for(let i=0;i<fields.length;i++){
        const v=need?need[i]&15:values[fields[i]];
        key=compact?key*16+v:key+String.fromCharCode(v);
      }
      return key;
    }
    function add(rule){
      const slot=levels[rule.level]??={items:new Map(),fifo:[]};
      const fields=rule.need.map(x=>x>>4);
      const id=fields.join(",");
      let group=slot.items.get(id);
      if(!group){
        group={fields,values:new Map()};
        slot.items.set(id,group);
      }
      const k=encode(rule.pc,fields,rule.need,null);
      if(group.values.has(k))return;
      group.values.set(k,rule);slot.fifo.push({id,k});size++;
      if(slot.fifo.length>maxPerLevel){
        const prev=slot.fifo.shift(),expired=slot.items.get(prev.id);
        expired.values.delete(prev.k);
        if(!expired.values.size)slot.items.delete(prev.id);
        evictions++;size--;
      }
    }
    function find(c,top,clocks,rounds){
      for(let k=Math.min(top,levels.length-1);k>=0;k--){
        if(!levels[k]||2**k>rounds||2**k>clocks)continue;
        for(const group of levels[k].items.values()){
          const r=group.values.get(encode(c.pc,group.fields,null,c.v));
          if(r&&r.clocks<=clocks)return r;
        }
      }
      return null;
    }
    function report(){return {rules:size,evictions,levels:levels.length,maxPerLevel}}
    return {add,find,report,maxPerLevel};
  }
  function equal(board,c,b){
    for(let i=0;i<board.n;i++)if(((c.pc[i]^b.pc[i])&board.units[i].phase)!==0)return false;
    for(let j=0;j<c.v.length;j++)if(c.v[j]!==b.v[j])return false;
    return true;
  }
  function checkpoint(c,clock,rounds){
    return {...entry(c),clock,rounds};
  }
  function align(n){
    if(n===0)return 48;
    const v=(n>>>0)||Math.floor(n/4294967296);
    return (n>>>0?0:32)+31-Math.clz32(v&-v);
  }
  function engine(board,previous,record=null){
    const {units,n,m}=board,execute=bind(board),caches=new Map();
    function bank(phase){
      if(!caches.has(phase)){
        if(caches.size===4)caches.delete(caches.keys().next().value);
        caches.set(phase,index(board));
      }
      return caches.get(phase);
    }
    function query(states,budget,byRound){
      const c=load(board,states);
      const phase=c.pc[0]&units[0].phase,cache=bank(phase),stack=[];
      const work={mode:"weighted",steps:0,compiled:0,folded:0,replays:0,switches:0,groups:1,
        rounds:0,partial:0,cuts:0,builds:0,reuses:0,compositions:0,top:0,skippedRounds:0,
        minCost:0,maxCost:0,periodRounds:0,periodClocks:0};
      let maxTime=byRound?budget*block:budget,maxRounds=byRound?budget:upper;
      let time=0,rounds=0,aligned=0,stop=false;
      let anchor=record?null:checkpoint(c,0,0),span=1,age=0;
      while(time<maxTime&&rounds<maxRounds){
        const left=maxTime-time,remaining=maxRounds-rounds;
        let rule=cache.find(c,align(aligned),left,remaining);
        if(rule){
          apply(c,rule);
          work.folded+=n*rule.clocks;
          work.reuses++;
          work.skippedRounds+=rule.rounds;
          work.top=Math.max(work.top,rule.level);
        }else{
          const before=entry(c);
          const taken=execute(c,phase,Math.min(block,left)),cost=Math.abs(taken);
          work.compiled+=n*cost;
          stop=taken<0;
          if((c.pc[0]&units[0].phase)!==phase){
            work.partial=cost;
            work.cuts=Number(cost===block);
            time+=cost;
            break;
          }
          work.minCost=work.minCost?Math.min(work.minCost,cost):cost;
          work.maxCost=Math.max(work.maxCost,cost);
          if(stop){time+=cost;rounds++;break}
          rule=materialize(board,c,before,cost);
          work.builds++;
          if(record)record.node(rule);
          cache.add(rule);
        }
        if(record)record.take(rule);
        time+=rule.clocks;rounds+=rule.rounds;aligned+=rule.rounds;
        while(stack.length&&stack[stack.length-1].level===rule.level){
          const a=stack.pop(),b=rule;
          rule=compose(a,b);
          if(record)record.node(rule,a,b);
          cache.add(rule);
          work.compositions++;
        }
        stack.push(rule);
        if(time===maxTime||rounds===maxRounds)break;
        if(!byRound&&work.builds>=2*cache.maxPerLevel&&work.folded<work.compiled){
          work.saturated=true;
          break;
        }
        if(anchor&&equal(board,c,anchor)){
          const cost=time-anchor.clock,length=rounds-anchor.rounds;
          const copies=Math.min(Math.floor((maxTime-time)/cost),Math.floor((maxRounds-rounds)/length));
          work.periodRounds=length;work.periodClocks=cost;
          if(copies){
            for(let i=0;i<n;i++)c.pc[i]+=((c.pc[i]-anchor.pc[i])&255)*(copies%256);
            for(let j=0;j<m;j++)c.counts[j]+=(c.counts[j]-anchor.counts[j])*copies;
            work.skippedRounds+=copies*length;
            work.folded+=n*copies*cost;
            rounds+=copies*length;time+=copies*cost;aligned=0;stack.length=0;
          }
          anchor=null;
        }else if(anchor&&++age===span){
          anchor=checkpoint(c,time,rounds);age=0;span*=2;
        }
      }
      work.rounds=rounds;
      if(!stop)c.hits.fill(0n);
      if(!stop&&!byRound&&time<budget){
        const q=previous().run(unload(c),budget-time);
        for(let i=0;i<m;i++)q.counts[i]+=c.counts[i];
        work.steps+=q.work.steps;
        work.folded+=q.work.folded;
        work.replays+=q.work.replays;
        work.switches=1;
        work.partial+=q.elapsed;
        q.elapsed+=time;
        q.work=work;
        return q;
      }
      return {states:unload(c),elapsed:time,hits:c.hits,counts:c.counts,work};
    }
    return {query,report:()=>Array.from(caches,([phase,b])=>({phase,...b.report()}))};
  }
  function analyze(board,pc){
    const u=board.units[0],entry=pc&u.phase,seen=new Set(),returns=[];
    let frontier=new Set([entry]),branches=0;
    for(let t=1;t<=block&&frontier.size;t++){
      const next=new Set();
      for(const i of frontier){
        const op=u.program[i];
        if(!seen.has(i)){
          seen.add(i);
          if(op.k===13||op.k===14)branches++;
        }
        if(op.k>=13)next.add((i+op.delta)&u.phase);
        if(op.k!==15)next.add((i+1)&u.phase);
      }
      if(next.delete(entry))returns.push(t);
      frontier=next;
    }
    return {phase:entry,min:returns[0]||0,max:returns.at(-1)||0,sites:seen.size,
      branches,open:frontier.size>0,variable:returns.length>1||frontier.size>0};
  }
  const prices=standalone?WeightedPrices:require("./costs.js");
  function factors(board,shape,horizon){
    const {n,m,units}=board;
    const l=Math.log1p,h=l(horizon),d=Math.log(n),e=l(m/n);
    const v=+shape.variable,p=+units.some(u=>u.publish!==0n),s=l(shape.sites),b=l(shape.branches);
    const f=l(units.reduce((a,u)=>a+u.tests,0)/n);
    return [1,h,h*h,d,e,f,s,b,l(shape.max-shape.min),v,+shape.open,p,
      d*h,e*h,v*h,p*h,s*h,b*h,l(shape.min),+!!shape.min];
  }
  function policyModel(board,hint){
    const stats=new Map();
    let count=0,gap=Infinity;
    function decide(shape,limit,forced){
      const uses=hint?Math.max(1,hint-count):1;
      const horizon=Math.min(gap,limit);
      const x=factors(board,shape,Math.min(horizon,prices?.max??horizon));
      const quotes={},first={},startup={},unit={},warm={};
      for(const k of ["dispatch","projection","weighted"]){
        const old=stats.get(k);
        function estimate(w){
          const log=w.reduce((a,b,i)=>a+x[i]*b,0);
          return Math.exp(Math.max(0,Math.min(40,log)));
        }
        const [cold,hot]=prices?prices[k].map(estimate):[1,1];
        warm[k]=hot;
        unit[k]=hot*Math.exp(old?.residual||0);
        startup[k]=old?0:Math.max(0,cold-hot);
        first[k]=old?unit[k]:cold;
        quotes[k]=first[k]+(uses-1)*unit[k];
      }
      let chosen="dispatch",reason="lowest predicted cost";
      for(const k of ["projection","weighted"])if(quotes[k]<quotes[chosen])chosen=k;
      if(prices&&limit>prices.max&&shape.min&&shape.variable){
        chosen="weighted";reason="variable path beyond calibration";
      }
      if(forced){chosen=forced==="project"?"projection":forced;reason="explicit request"}
      const a=first[chosen]-first.dispatch,b=unit.dispatch-unit[chosen];
      return {chosen,uses,reason,horizon,estimate:quotes[chosen],setup:startup[chosen],
        saving:quotes.dispatch-quotes[chosen],breakEven:b>0?Math.max(1,1+Math.ceil(a/b)):null,
        predictedWarm:warm[chosen],fresh:!stats.has(chosen)};
    }
    function observe(plan,q,ns){
      count++;
      const k=plan.chosen,old=stats.get(k);
      if(old){
        const residual=Math.max(-4,Math.min(4,Math.log(Math.max(1,ns)/plan.predictedWarm)));
        old.residual=(3*old.residual+residual)/4;
      }else stats.set(k,{residual:0});
      if(q.hits.some(Boolean))gap=Number.isFinite(gap)?(gap+3*q.elapsed)/4:q.elapsed;
      else if(q.elapsed)gap=Math.max(gap,q.elapsed);
    }
    return {decide,observe};
  }
  function compile(devices,wires,policy="auto",options={}){
    const hint=number(options.uses===undefined?0:options.uses,0,Number.MAX_SAFE_INTEGER);
    if(!["auto","weighted","projection","project","dispatch","dense","sparse"].includes(policy))throw RangeError("policy");
    const board=lower(devices,wires),{n,m}=board;
    const model=policyModel(board,hint);
    const cap=Math.min(upper,Math.floor(Number.MAX_SAFE_INTEGER/(2*n)));
    const snapshot=structuredClone([devices,wires]);
    let old,projected,weighted,last,shape;
    const dispatch=()=>old??=original.compile(...snapshot,["dense","sparse"].includes(policy)?policy:"auto");
    const projection=()=>projected??=prior.compile(...snapshot,policy==="project"?"project":"auto",{uses:hint});
    function run(states,limit,byRound){
      number(limit,0,byRound?Math.floor(cap/block):cap);
      list(states,n,n);
      const pc=number(states[0].pc,0,255);
      if(!shape||shape.phase!==(pc&board.units[0].phase))shape=analyze(board,pc);
      const forced=byRound?"weighted":policy==="auto"?null:policy==="sparse"||policy==="dense"?"dispatch":policy;
      last=model.decide(shape,byRound?limit*block:limit,forced);
      const start=performance.now();
      let q;
      if(last.chosen==="weighted"){
        weighted??=engine(board,dispatch);
        q=weighted.query(states,limit,byRound);
      }else if(last.chosen==="projection"||last.chosen==="project")q=projection().run(states,limit);
      else{
        q=dispatch().run(states,limit);
        q.work.compiled=0;
      }
      last.actual=Math.max(1,Math.round((performance.now()-start)*1e6));
      model.observe(last,q,last.actual);
      q.work.decision={...last};
      return q;
    }
    function certificate(states,rounds){
      if(n!==1||m!==0||board.units[0].tests)throw RangeError("certificate requires one unobserved device");
      number(rounds,0,Math.floor(cap/block));
      const nodes=[],used=[],ids=new WeakMap();
      const record={
        node(rule,a,b){
          if(nodes.length>=65536)throw RangeError("certificate capacity");
          ids.set(rule,nodes.length);
          nodes.push({left:a?ids.get(a):-1,right:b?ids.get(b):-1,rule});
        },
        take(rule){
          if(used.length>=65536)throw RangeError("trace capacity");
          used.push(ids.get(rule));
        }
      };
      const result=engine(board,dispatch,record).query(states,rounds,true);
      if(result.work.rounds!==rounds)throw RangeError("incomplete certificate");
      return {result,nodes,used,phase:board.units[0].phase};
    }
    return {certificate,run:(s,t)=>run(s,t,false),measure:(s,r)=>run(s,r,true),
      info:()=>({decision:last?{...last}:null,shape:shape?{...shape}:null,banks:weighted?.report()||[]})};
  }
  return {compile,features:(d,w,pc,h)=>{
    const board=lower(d,w);
    return factors(board,analyze(board,pc),h);
  }};
})();
if(typeof module!=="undefined")module.exports=Weighted;
