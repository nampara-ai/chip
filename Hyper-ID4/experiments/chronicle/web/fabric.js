"use strict";
const ChronicleFabric=(()=>{
  class Refusal extends Error{
    constructor(message){
      super(message);
      this.name="FabricRefusal";
    }
  }
  const layers=new WeakMap(),maxPeriod=1n<<4096n;
  const identity=Array.from({length:16},(_,i)=>i);
  const modes=["set","xor","add"];
  function integer(v,min,max){
    if(!Number.isSafeInteger(v)||v<min||v>max)throw RangeError("invalid fabric integer");
    return v;
  }
  function time(v,min=0n){
    if(Number.isSafeInteger(v))v=BigInt(v);
    if(typeof v!=="bigint"||v<min)throw RangeError("invalid fabric clock");
    return v;
  }
  function array(xs,min,max){
    if(!Array.isArray(xs))throw TypeError("expected array");
    integer(xs.length,min,max);
    for(let i=0;i<xs.length;i++)if(!Object.hasOwn(xs,i))throw TypeError("missing element");
    return xs;
  }
  function record(x,keys){
    if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw TypeError("fabric record");
  }
  function clock(c){
    if(!layers.has(c))throw TypeError("unverified clock");
    return c;
  }
  function gcd(x,y){
    while(y)[x,y]=[y,x%y];
    return x;
  }
  function build(steps){
    if(steps.length>256)throw new Refusal("clock depth");
    let period=1n,pulses=1n;
    for(const s of steps){
      const g=gcd(pulses,s.period);
      period*=s.period/g;
      pulses=pulses/g*s.pulses;
      if(period>=maxPeriod)throw new Refusal("clock period");
    }
    function count(t){
      let m=time(t);
      for(const s of steps)m=s.rank(m);
      return m;
    }
    function select(k){
      let m=time(k,1n);
      if(!pulses)return null;
      for(let i=steps.length-1;i>=0;i--)m=steps[i].pick(m);
      return m;
    }
    function phaseAt(t){
      let m=time(t);
      for(let i=0;i+1<steps.length;i++)m=steps[i].rank(m);
      const s=steps.at(-1);
      return (m+s.offset)%s.period;
    }
    const c=Object.freeze({period,pulses,count,select,phaseAt,next:t=>select(count(t)+1n)});
    layers.set(c,steps);
    return c;
  }
  function division(period,offset){
    return {period,pulses:1n,offset,rank:t=>(t+offset)/period,pick:k=>period*k-offset};
  }
  function divider(period,phase=0n){
    const p=time(period,1n),q=time(phase);
    if(q>=p)throw RangeError("divider phase");
    return build([division(p,q)]);
  }
  function compose(parent,child){
    const a=layers.get(clock(parent)).slice(),b=layers.get(clock(child));
    if(!a.at(-1).gate&&!b[0].gate){
      const first=a.pop(),last=b[0];
      a.push(division(first.period*last.period,first.offset+first.period*last.offset));
      return build(a.concat(b.slice(1)));
    }
    return build(a.concat(b));
  }
  function gate(parent,pattern){
    const base=layers.get(clock(parent));
    const m=array(pattern,1,65536).length,period=BigInt(m),prefix=[0n],indices=[];
    for(let i=0;i<m;i++){
      if(integer(pattern[i],0,1))indices.push(BigInt(i+1));
      prefix.push(BigInt(indices.length));
    }
    const pulses=BigInt(indices.length);
    return build(base.concat([{
      gate:true,period,pulses,offset:0n,
      rank:t=>t/period*pulses+prefix[Number(t%period)],
      pick:k=>(k-1n)/pulses*period+indices[Number((k-1n)%pulses)]
    }]));
  }
  function apply(x,phase,value){
    return phase===0?value:phase===1?x^value:(x+value)&15;
  }
  function commute(a,b){
    return identity.every(x=>a[b[x]]===b[a[x]]);
  }
  function classify(wires){
    const maps=new Map();
    let period=1n;
    for(const w of wires){
      const key=w.phase*16+w.value;
      if(!maps.has(key))maps.set(key,identity.map(x=>apply(x,w.phase,w.value)));
      if(period){
        period=period/gcd(period,w.clock.period)*w.clock.period;
        if(period>=maxPeriod)period=null;
      }
    }
    const ops=[...maps.values()];
    const abelian=ops.every((a,i)=>ops.slice(0,i).every(b=>commute(a,b)));
    return {wires,period,abelian};
  }
  function budget(work,n){
    if(n>work.left)throw new Refusal("delivery expansion budget");
    work.left-=n;
  }
  function calendar(wires,lo,hi,work){
    const events=[];
    for(const w of wires){
      const before=w.clock.count(lo),n=w.clock.count(hi)-before;
      if(n>BigInt(work.left))throw new Refusal("delivery expansion budget");
      budget(work,Number(n));
      for(let k=1n;k<=n;k++)events.push({at:w.clock.select(before+k),w});
    }
    work.orderedEvents+=events.length;
    return events.sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:a.w.phase-b.w.phase||a.w.id-b.w.id);
  }
  function folded(group,x,lo,hi,work){
    const {wires,period,abelian}=group;
    if(abelian){
      for(const w of wires){
        const n=w.clock.count(hi)-w.clock.count(lo);
        work.counted+=n;
        if(!n)continue;
        if(w.phase===0)x=w.value;
        if(w.phase===1&&n%2n)x^=w.value;
        if(w.phase===2)x=(x+Number(n%16n)*w.value)&15;
      }
      return x;
    }
    const span=hi-lo,repeats=period?span/period:0n;
    const end=repeats>1n?lo+period:hi;
    const events=calendar(wires,lo,end,work);
    if(repeats>1n){
      const map=identity.slice();
      for(const {w} of events)for(let j=0;j<16;j++)map[j]=apply(map[j],w.phase,w.value);
      work.periodCopies+=repeats;
      let n=repeats,power=map;
      while(n){
        if(n&1n)x=power[x];
        n>>=1n;
        if(n){
          power=power.map(y=>power[y]);
          work.squares++;
        }
      }
    }
    const tail=repeats>1n?lo+span%period:hi;
    for(const {at,w} of events){
      if(at>tail)break;
      x=apply(x,w.phase,w.value);
    }
    return x;
  }
  function gaps(delays){
    const pulses=BigInt(array(delays,1,65536).length),times=[];
    let period=0n;
    for(const delay of delays){
      period+=time(delay,1n);
      if(period>=maxPeriod)throw new Refusal("clock period");
      times.push(period);
    }
    function rank(t){
      let l=0,r=times.length;
      const residue=t%period;
      while(l<r){
        const m=(l+r)>>>1;
        if(times[m]<=residue)l=m+1;else r=m;
      }
      return t/period*pulses+BigInt(l);
    }
    return build([{
      gate:true,period,pulses,offset:0n,rank,
      pick:k=>(k-1n)/pulses*period+times[Number((k-1n)%pulses)]
    }]);
  }
  function compile(spec){
    record(spec,["size","wires","reads","limit"]);
    const size=integer(spec.size,1,65536);
    const digit=i=>integer(i,0,size-1),nibble=v=>integer(v,0,15);
    const limit=spec.limit===undefined?65536:integer(spec.limit,0,1048576);
    const reads=array(spec.reads===undefined?[]:spec.reads,0,65536).map((r,id)=>{
      record(r,["clock","digit"]);
      return {id,clock:clock(r.clock),digit:digit(r.digit)};
    });
    const dynamic=[],groups=new Map(),publications=[];
    const wires=array(spec.wires,0,65536).map((w,id)=>{
      const variable=w.source!==undefined;
      record(w,["clock","digit","mode","publish",...(variable?["source","scale","bias"]:["value"])]);
      const phase=modes.indexOf(w.mode);
      if(phase<0||w.publish!==undefined&&typeof w.publish!=="boolean")throw TypeError("fabric mode or publication");
      const row={id,clock:clock(w.clock),phase,digit:digit(w.digit)};
      if(w.publish)publications.push(row);
      if(variable){
        row.source=digit(w.source);
        row.scale=w.scale===undefined?1:integer(w.scale,-128,127);
        row.bias=w.bias===undefined?0:integer(w.bias,-128,127);
        if(row.scale&15){dynamic.push(row);return row}
        row.value=row.bias&15;
      }else row.value=nibble(w.value);
      if(!groups.has(row.digit))groups.set(row.digit,[]);
      groups.get(row.digit).push(row);
      return row;
    });
    for(const [d,rows] of groups)groups.set(d,classify(rows));
    function run(input,from,to,edits=[]){
      const start=time(from),end=time(to,start);
      const ram=array(input,size,size).map(nibble);
      let last=start,at=end;
      const changes=array(edits,0,1048576).map(e=>{
        record(e,["at","digit","value"]);
        last=time(e.at,last);
        if(last===start||last>end)throw RangeError("edit interval");
        return {at:last,digit:digit(e.digit),value:nibble(e.value)};
      });
      const next=c=>c.clock.next(start);
      for(const rows of [publications,reads])for(const r of rows){
        const event=next(r);
        if(event!==null&&event<at)at=event;
      }
      const hits=publications.filter(w=>next(w)===at).map(w=>w.id);
      const sample=reads.filter(r=>next(r)===at);
      const counts=wires.map(w=>w.clock.count(at)-w.clock.count(start));
      const work={left:limit,visits:0,orderedEvents:0,clockPulses:counts.reduce((x,y)=>x+y,0n),counted:0n,periodCopies:0n,squares:0,
        materializations:0,windows:Array(size).fill(0),edits:0,dynamic:0};
      const cursor=Array(size).fill(start);
      function settle(d,t){
        if(t<cursor[d])throw Error("inverted fabric interval");
        if(t===cursor[d])return;
        const group=groups.get(d);
        if(group){
          work.visits+=group.wires.length;
          if(work.visits>wires.length+2*limit)throw new Refusal("delivery visits");
          ram[d]=folded(group,ram[d],cursor[d],t,work);
          work.windows[d]++;
          work.materializations++;
        }
        cursor[d]=t;
      }
      function change(e){
        ram[e.digit]=e.value;
        cursor[e.digit]=e.at;
        work.edits++;
      }
      const events=calendar(dynamic,start,at,work);
      work.dynamic=events.length;
      let i=0,j=0;
      function tick(t){
        const batch=[],targets=new Set();
        while(i<events.length&&events[i].at===t){
          const w=events[i++].w;
          settle(w.source,t-1n);
          targets.add(w.digit);
          batch.push({w,value:(ram[w.source]*w.scale+w.bias)&15});
        }
        for(const d of targets){
          settle(d,t-1n);
          const group=groups.get(d);
          if(group){
            budget(work,group.wires.length);
            for(const w of group.wires)if(w.clock.count(t)!==w.clock.count(t-1n)){
              batch.push({w,value:w.value});
              work.orderedEvents++;
            }
          }
        }
        batch.sort((a,b)=>a.w.phase-b.w.phase||a.w.id-b.w.id);
        for(const {w,value} of batch){
          ram[w.digit]=apply(ram[w.digit],w.phase,value);
          cursor[w.digit]=t;
        }
      }
      while(i<events.length&&events[i].at<at){
        const t=events[i].at;
        while(j<changes.length&&changes[j].at<t)change(changes[j++]);
        tick(t);
      }
      while(j<changes.length&&changes[j].at<at)change(changes[j++]);
      const values=sample.map(({id,digit})=>{
        settle(digit,at-1n);
        return {id,digit,value:ram[digit]};
      });
      if(i<events.length)tick(at);
      for(const d of groups.keys())settle(d,at);
      const observed=ram.slice();
      while(j<changes.length&&changes[j].at===at)change(changes[j++]);
      const status=hits.length?"published":values.length?"read":"deadline";
      return {ram,observed,at,elapsed:at-start,status,counts,hits,reads:values,work};
    }
    function info(){
      return {size,limit,dynamic:dynamic.map(w=>w.id),channels:[...groups].map(([digit,g])=>({
        digit,period:g.period,commuting:g.abelian,ids:g.wires.map(w=>w.id)
      }))};
    }
    return Object.freeze({run,info});
  }
  function compileBoard(devices,wires,options={}){
    record(options,["limit"]);
    const limit=options.limit===undefined?65536:integer(options.limit,0,1048576);
    function mask(bits){
      if(typeof bits!=="bigint"||bits<0n||bits>=1n<<64n)throw RangeError("board mask");
      return bits;
    }
    function field(pair){
      if(pair===undefined)return [0,0];
      return array(pair,2,2).map(v=>integer(v,0,255));
    }
    const units=array(devices,1,256).map(d=>{
      record(d,["rom","watches","publish"]);
      const rom=array(d.rom,1,256).map(op=>{
        const kind=integer(op,0,255)>>4;
        if(kind&&kind<13)throw new Refusal("board changes private state");
        return op;
      });
      const watches=array(d.watches,0,64).map((w,i)=>{
        record(w,["op","pc"]);
        const [om,ov]=field(w.op),[pm,pv]=field(w.pc);
        return {om,ov,pm,pv,bit:1n<<BigInt(i)};
      });
      return {rom,watches,publish:mask(d.publish)};
    });
    const n=units.length;
    const links=array(wires,0,4096).map(w=>{
      record(w,["source","target","trigger","index","field","mode","digit","bias","scale"]);
      const field=["ram","reg","flags","pc"].indexOf(w.field);
      if(field<0||!modes.includes(w.mode)||!mask(w.trigger))throw RangeError("board wire");
      const source=integer(w.source,0,n-1),target=integer(w.target,0,n-1);
      const digit=16*target+integer(w.digit,0,15);
      const index=integer(w.index,0,[15,3,0,1][field]);
      const scale=integer(w.scale,-128,127),bias=integer(w.bias,-128,127);
      if(field===3&&(scale&15))throw new Refusal("varying PC payload");
      return {field,source,digit,index,scale,bias,mode:w.mode,trigger:w.trigger};
    });
    function trace(unit,start){
      const seen=new Map(),pcs=[],masks=[];
      let pc=start.pc,first=null;
      while(!seen.has(pc)){
        seen.set(pc,pcs.length);
        pcs.push(pc);
        const op=unit.rom[pc]||0,k=op>>4;
        const taken=k===15||k===13&&(start.flags&1)||k===14&&(start.flags&2);
        pc=(pc+(taken?((op&15)^8)-8:1))&255;
        let bits=0n;
        for(const {om,ov,pm,pv,bit} of unit.watches)if(!((op^ov)&om)&&!((pc^pv)&pm))bits|=bit;
        masks.push(bits);
        if(first===null&&(bits&unit.publish))first=BigInt(pcs.length);
      }
      const lead=seen.get(pc),period=pcs.length-lead;
      const index=t=>t<lead?Number(t):lead+Number((t-BigInt(lead))%BigInt(period));
      return {lead,period,first,pc:t=>pcs[index(t)],hits:t=>masks[index(t)]};
    }
    function chart(states){
      const paths=states.map((s,i)=>trace(units[i],s));
      const lead=Math.max(...paths.map(p=>p.lead));
      const first=paths.reduce((best,p)=>p.first!==null&&(best===null||p.first<best)?p.first:best,null);
      const unit=divider(1);
      function part(start,prefix){
        const lanes=links.map(w=>{
          const p=paths[w.source],s=states[w.source];
          const pattern=Array.from({length:prefix?lead:p.period},(_,i)=>Number(!!(p.hits(BigInt(i+start))&w.trigger)));
          const lane={digit:w.digit,clock:gate(unit,pattern),mode:w.mode};
          if(w.field===0)return {...lane,source:16*w.source+w.index,scale:w.scale,bias:w.bias};
          const x=w.field===1?s.regs>>(4*w.index):w.field===2?s.flags:0;
          return {...lane,value:(w.scale*x+w.bias)&15};
        });
        return compile({size:16*n,wires:lanes,limit});
      }
      return {lead:BigInt(lead),first,paths,prefix:lead?part(0,true):null,steady:part(lead,false)};
    }
    let retained=null,builds=0;
    function execute(states,budget,unit){
      const t=time(budget);
      const input=array(states,n,n).map(s=>({
        pc:integer(s.pc,0,255),regs:integer(s.regs,0,65535),flags:integer(s.flags,0,15),
        ram:array(s.ram,16,16).map(x=>integer(x,0,15))
      }));
      const key=JSON.stringify(input.map(s=>[s.pc,s.regs,s.flags]));
      if(!retained||key!==retained.key){
        retained={key,...chart(input)};
        builds++;
      }
      const {lead,first,paths,prefix,steady}=retained;
      const published=first!==null&&first<=t,elapsed=published?first:t;
      let memory=input.flatMap(s=>s.ram);
      const counts=links.map(()=>0n),parts=[];
      function fold(plan,duration){
        const r=plan.run(memory,0n,duration);
        memory=r.ram;
        parts.push(r.work);
        for(let i=0;i<counts.length;i++)counts[i]+=r.counts[i];
      }
      if(lead&&elapsed)fold(prefix,elapsed<lead?elapsed:lead);
      if(elapsed>lead)fold(steady,elapsed-lead);
      const result=input.map((s,i)=>({...s,pc:paths[i].pc(elapsed),ram:memory.slice(16*i,16*i+16)}));
      const hits=units.map((u,i)=>published?paths[i].hits(elapsed-1n)&u.publish:0n);
      return {states:result,hits,counts:counts.map(unit),elapsed:unit(elapsed),complete:true,
        status:published?"published":"deadline",work:{mode:"fabric",builds,parts}};
    }
    function run(s,t){
      return execute(s,integer(t,0,Number.MAX_SAFE_INTEGER),Number);
    }
    function runBig(s,t){
      if(typeof t!=="bigint")throw TypeError("BigInt deadline required");
      return execute(s,t,BigInt);
    }
    return Object.freeze({run,runBig,info:()=>({builds})});
  }
  return Object.freeze({divider,compose,gate,gaps,compile,compileBoard,Refusal});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ChronicleFabric;
else globalThis.ChronicleFabric=ChronicleFabric;
