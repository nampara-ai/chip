"use strict";
const ChronicleFactory=(()=>{
  const node=typeof module!=="undefined";
  const fabric=node?require("../web/fabric.js"):ChronicleFabric;
  const history=node?require("../web/history.js"):ChronicleHistory;
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const min=(a,b)=>a<b?a:b;
  const uint=x=>typeof x==="bigint"&&x>=0n;
  const rateLimit=1000000000;
  const blockLimit=2000000;
  const recordLimit=8192;
  function demand(ok,msg="invalid factory input"){
    if(!ok)throw RangeError(msg);
  }
  function int(x,low,high){
    demand(Number.isSafeInteger(x)&&x>=low&&x<=high);
    return x;
  }
  function list(a,lo,hi){
    demand(Array.isArray(a)&&a.length>=lo&&a.length<=hi);
    for(let i=0;i<a.length;i++)demand(Object.hasOwn(a,i));
    return a;
  }
  function clock(c){
    const period=int(c.period,1,rateLimit);
    const phase=int(c.phase??0,0,period-1);
    return Object.freeze({period,phase});
  }
  function normalize(c){
    const lanes=list(c.lanes,1,16).map(l=>Object.freeze({...clock(l),capacity:int(l.capacity,1,65535)}));
    return Object.freeze({...clock(c),lanes:Object.freeze(lanes)});
  }
  function model(c){
    const feeds=c.lanes.map(l=>fabric.divider(BigInt(l.period),BigInt(l.phase)));
    const service=fabric.divider(BigInt(c.period),BigInt(c.phase));
    const wires=feeds.map((clock,i)=>({clock,mode:"add",value:(2*i+1)&15,digit:0}));
    wires.push({clock:service,mode:"xor",value:8,digit:0});
    return {service,feeds,bus:fabric.compile({size:1,wires})};
  }
  function initialCell(c){
    return {q:c.lanes.map(()=>0),turn:0,shipped:c.lanes.map(()=>0n),blocked:c.lanes.map(()=>0n),
      enabled:c.lanes.map(()=>true),packing:true,idle:0n,bus:0};
  }
  function validate(c,s){
    const n=c.lanes.length;
    for(const a of [s.q,s.enabled,s.shipped,s.blocked])list(a,n,n);
    int(s.turn,0,n-1);
    int(s.bus,0,15);
    demand(uint(s.idle)&&typeof s.packing==="boolean");
    for(let i=0;i<n;i++){
      int(s.q[i],0,c.lanes[i].capacity);
      demand(typeof s.enabled[i]==="boolean"&&uint(s.shipped[i])&&uint(s.blocked[i]));
    }
  }
  function countSteps(work){
    if(++work.blocks>blockLimit)throw RangeError("factory work budget exhausted");
  }
  function compressed(m,c,s,start,end,event,work){
    const live=[];
    let period=BigInt(c.period);
    for(let i=0;i<s.q.length;i++)if(s.enabled[i]){
      live.push(i);
      const p=BigInt(c.lanes[i].period);
      period=period/gcd(period,p)*p;
    }
    const select=(i,k)=>m.feeds[i].select(k);
    const out=(t,lanes=null)=>{
      const bus=m.bus.run([s.bus],start,t);
      if(bus.at!==t)throw Error("unexpected telemetry stop");
      s.bus=bus.ram[0];
      return {t,lanes};
    };
    function feed(a,b,released=-1){
      if(b<=a||!live.length)return null;
      countSteps(work);
      let stop=b,lanes=null;
      if(event==="full"||event==="blocked"){
        for(const i of live){
          const slots=c.lanes[i].capacity-s.q[i];
          if(event==="full"&&!slots)continue;
          const k=BigInt(slots)+BigInt(event==="blocked");
          const first=select(i,m.feeds[i].count(a)+k);
          if(first>stop||(event==="full"&&i===released&&first===a+1n))continue;
          if(first<stop||!lanes)lanes=[];
          stop=first;
          lanes.push(i);
        }
      }
      for(const i of live){
        const n=m.feeds[i].count(stop)-m.feeds[i].count(a);
        const pushed=min(n,BigInt(c.lanes[i].capacity-s.q[i]));
        s.q[i]+=Number(pushed);
        s.blocked[i]+=n-pushed;
      }
      return lanes?out(stop,lanes):null;
    }
    if(!s.packing)return feed(start,end)||out(end);
    let now=min(end,m.service.next(start)-1n);
    const first=feed(start,now);
    if(first)return first;
    let seen=end-now>=period?new Map():null;
    while(now<end){
      if(!live.length&&!s.q.some(Boolean)){
        s.idle+=m.service.count(end)-m.service.count(now);
        break;
      }
      if(seen){
        const key=[now%period,s.turn,...s.q].join("/");
        const old=seen.get(key);
        if(old){
          const span=now-old.at;
          const repeats=(end-now)/span;
          if(repeats){
            for(let i=0;i<s.q.length;i++){
              s.shipped[i]+=(s.shipped[i]-old.shipped[i])*repeats;
              s.blocked[i]+=(s.blocked[i]-old.blocked[i])*repeats;
            }
            s.idle+=(s.idle-old.idle)*repeats;
            now+=span*repeats;
            work.repeatedCellTicks+=span*repeats;
            if(now===end)break;
          }
          seen=null;
        }else if(seen.size>=recordLimit)seen=null;
        else{
          seen.set(key,{at:now,idle:s.idle,shipped:s.shipped.slice(),blocked:s.blocked.slice()});
          work.records++;
        }
      }
      countSteps(work);
      let shipped=-1,released=-1;
      for(let j=0;j<s.q.length;j++){
        const i=(s.turn+j)%s.q.length;
        if(!s.q[i])continue;
        if(s.q[i]===c.lanes[i].capacity)released=i;
        s.q[i]--;
        s.shipped[i]++;
        s.turn=(i+1)%s.q.length;
        shipped=i;
        break;
      }
      if(shipped<0)s.idle++;
      const next=min(now+BigInt(c.period),end);
      if(event==="shipped"&&shipped>=0){
        feed(now,now+1n);
        return out(now+1n,[shipped]);
      }
      const hit=feed(now,next,released);
      if(hit)return hit;
      now=next;
    }
    return out(end);
  }
  function automatic(load,c,s,start,end,event,work,eventBudget){
    let period=BigInt(c.period);
    const n=s.q.length,dt=end-start;
    let events=dt/period+1n;
    for(let i=0;i<n;i++)if(s.enabled[i]){
      const p=BigInt(c.lanes[i].period);
      events+=dt/p+1n;
      period=period/gcd(period,p)*p;
    }
    const cycles=period/BigInt(c.period);
    const bounded=dt<=BigInt(Number.MAX_SAFE_INTEGER-rateLimit);
    if(!event&&bounded&&(events<=eventBudget||(dt<period*2n&&s.packing))&&events<=BigInt(blockLimit-work.blocks)){
      work.scheduled++;
      return scheduled(null,c,s,start,end,event,work);
    }
    const m=load();
    if(event||!s.packing||dt<period*2n||cycles*BigInt(n)>65536n||period>BigInt(Number.MAX_SAFE_INTEGER-rateLimit-65535)){
      work.projected++;
      return compressed(m,c,s,start,end,event,work);
    }
    work.epochs++;
    const slots=Number(cycles),first=Number(m.service.next(start)-start);
    const counts=new Float64Array(n*(slots+1));
    const cap=c.lanes.map(l=>l.capacity);
    for(let i=0;i<n;i++)if(s.enabled[i]){
      const rate=c.lanes[i].period;
      const offset=Number(m.feeds[i].phaseAt(start));
      let previous=0;
      for(let j=0;j<slots;j++){
        const pulses=Math.floor((first-1+j*c.period+offset)/rate);
        counts[j*n+i]=pulses-previous;
        previous=pulses;
      }
      counts[slots*n+i]=Number(period/BigInt(rate))-previous;
    }
    let seen=new Map(),now=start;
    const shipped=Array(n),blocked=Array(n);
    while(now+period<=end){
      if(seen){
        const key=[s.turn,...s.q].join("/");
        const old=seen.get(key);
        if(old){
          const span=now-old.t,repeats=(end-now)/span;
          if(repeats){
            for(let i=0;i<n;i++){
              s.shipped[i]+=(s.shipped[i]-old.shipped[i])*repeats;
              s.blocked[i]+=(s.blocked[i]-old.blocked[i])*repeats;
            }
            s.idle+=(s.idle-old.idle)*repeats;
            now+=repeats*span;
            work.repeatedCellTicks+=repeats*span;
            if(now+period>end)break;
          }
          seen=null;
        }else if(seen.size>=recordLimit)seen=null;
        else{
          seen.set(key,{t:now,shipped:s.shipped.slice(),blocked:s.blocked.slice(),idle:s.idle});
          work.records++;
        }
      }
      work.blocks+=slots;
      if(work.blocks>blockLimit)throw RangeError("factory work budget exhausted");
      shipped.fill(0);
      blocked.fill(0);
      let idle=0;
      for(let j=0;j<=slots;j++){
        if(j){
          let k=0;
          for(;k<n;k++){
            const i=(s.turn+k)%n;
            if(s.q[i]){
              s.q[i]--;
              s.turn=(i+1)%n;
              shipped[i]++;
              break;
            }
          }
          if(k===n)idle++;
        }
        for(let i=0;i<n;i++){
          const value=s.q[i]+counts[j*n+i];
          if(value>cap[i]){
            blocked[i]+=value-cap[i];
            s.q[i]=cap[i];
          }else s.q[i]=value;
        }
      }
      for(let i=0;i<n;i++){
        s.shipped[i]+=BigInt(shipped[i]);
        s.blocked[i]+=BigInt(blocked[i]);
      }
      s.idle+=BigInt(idle);
      now+=period;
    }
    s.bus=m.bus.run([s.bus],start,now).ram[0];
    if(now===end)return {t:now,lanes:null};
    return compressed(m,c,s,now,end,null,work);
  }
  function scheduled(_,c,s,start,end,event,work){
    demand(end-start<=BigInt(Number.MAX_SAFE_INTEGER-rateLimit),"host event horizon");
    const n=s.q.length,until=Number(end-start);
    const next=ch=>ch.period-Number((start+BigInt(ch.phase))%BigInt(ch.period));
    const due=c.lanes.map((l,i)=>s.enabled[i]?next(l):Infinity);
    const shipped=Array(n).fill(0),blocked=Array(n).fill(0);
    let dock=s.packing?next(c):Infinity,idle=0,stop=until,lanes=null;
    for(;;){
      let tick=dock;
      for(let j=0;j<n;j++)if(due[j]<tick)tick=due[j];
      if(tick>until)break;
      countSteps(work);
      let served=-1;
      if(dock===tick){
        let i=s.turn;
        do{
          if(s.q[i]>0){
            s.q[i]--;
            shipped[i]++;
            served=i;
            s.turn=(i+1)%n;
            if(event==="shipped")lanes=[i];
            break;
          }
          i=(i+1)%n;
        }while(i!==s.turn);
        if(served<0)idle++;
        dock+=c.period;
      }
      for(let i=0;i<n;i++)if(due[i]===tick){
        const l=c.lanes[i];
        due[i]+=l.period;
        if(s.q[i]===l.capacity){
          blocked[i]++;
          if(event==="blocked")(lanes??=[]).push(i);
        }else if(++s.q[i]===l.capacity&&served!==i&&event==="full"){
          (lanes??=[]).push(i);
        }
      }
      if(lanes){stop=tick;break}
    }
    s.idle+=BigInt(idle);
    const t=start+BigInt(stop);
    const raw=x=>(t+BigInt(x.phase))/BigInt(x.period)-(start+BigInt(x.phase))/BigInt(x.period);
    let signal=BigInt(s.bus)+8n*raw(c);
    for(let j=0;j<n;j++){
      s.shipped[j]+=BigInt(shipped[j]);
      s.blocked[j]+=BigInt(blocked[j]);
      signal+=raw(c.lanes[j])*BigInt(2*j+1);
    }
    s.bus=Number(signal%16n);
    return {t,lanes};
  }
  function scalar(_,c,s,start,end,event,work){
    for(let t=start+1n;t<=end;t++){
      countSteps(work);
      const pulse=clock=>(t+BigInt(clock.phase))%BigInt(clock.period)===0n;
      const before=s.q.slice(),hits=[];
      if(pulse(c)){
        s.bus^=8;
        if(s.packing){
          const choices=before.map((v,i)=>i).filter(i=>before[i]>0);
          const i=choices.find(j=>j>=s.turn)??choices[0];
          if(i===undefined)s.idle++;
          else{
            s.turn=(i+1)%s.q.length;
            s.q[i]--;
            s.shipped[i]++;
            if(event==="shipped")hits.push(i);
          }
        }
      }
      c.lanes.forEach((l,i)=>{
        if(pulse(l)){
          s.bus=(s.bus+2*i+1)%16;
          if(s.enabled[i]){
            if(s.q[i]<l.capacity)s.q[i]++;
            else{
              s.blocked[i]++;
              if(event==="blocked")hits.push(i);
            }
          }
        }
        if(event==="full"&&before[i]!==l.capacity&&s.q[i]===l.capacity)hits.push(i);
      });
      if(hits.length)return {t,lanes:hits};
    }
    return {t:end,lanes:null};
  }
  function create(spec,options={}){
    const eventBudget=BigInt(int(options.eventBudget??1024,0,blockLimit));
    const config=Object.freeze(list(spec,1,512).map(normalize));
    const machines=[];
    const initial=()=>({t:0n,cells:config.map(initialCell)});
    function copy(s){
      demand(uint(s.t));
      list(s.cells,config.length,config.length).forEach((x,i)=>validate(config[i],x));
      return {t:s.t,cells:s.cells.map(x=>({
        turn:x.turn,bus:x.bus,idle:x.idle,packing:x.packing,
        q:x.q.slice(),enabled:x.enabled.slice(),shipped:x.shipped.slice(),blocked:x.blocked.slice()
      }))};
    }
    function query(s,delta,watch,method){
      demand(uint(delta),"BigInt duration required");
      const state=copy(s),work={blocks:0,repeatedCellTicks:0n,records:0,scheduled:0,projected:0,epochs:0};
      let end=s.t+delta,hit=null;
      const run=(i,e)=>{
        const load=()=>machines[i]??=model(config[i]);
        const machine=method===compressed?load():load;
        return method(machine,config[i],state.cells[i],s.t,end,e,work,eventBudget);
      };
      if(watch!==undefined&&watch!==null){
        const {cell,event}=watch;
        int(cell,0,config.length-1);
        demand(["full","blocked","shipped"].includes(event));
        const r=run(cell,event);
        end=r.t;
        if(r.lanes)hit={t:end,cell,event,lanes:r.lanes};
      }
      for(let i=0;i<config.length;i++)if(i!==watch?.cell)run(i,null);
      state.t=end;
      return {state,hit,work};
    }
    function edit(s,e){
      const result=copy(s);
      const x=result.cells[int(e.cell,0,config.length-1)];
      demand(typeof e.enabled==="boolean");
      if(e.lane===undefined)x.packing=e.enabled;
      else x.enabled[int(e.lane,0,x.q.length-1)]=e.enabled;
      return result;
    }
    const advance=(s,n,w)=>query(s,n,w,automatic);
    return Object.freeze({config,initial,advance,edit,
      project:(s,n,w)=>query(s,n,w,compressed),reference:(s,n,w)=>query(s,n,w,scheduled),scalar:(s,n,w)=>query(s,n,w,scalar),
      history:()=>history.create(initial(),(s,n)=>advance(s,n).state,edit)});
  }
  function demo(count=1){
    return Array.from({length:int(count,1,512)},(_,i)=>({
      period:90,phase:(i*7+24)%90,
      lanes:[{period:180,phase:(i*5+61)%180,capacity:7},{period:225,phase:(i*13+5)%225,capacity:6},
        {period:300,phase:(i*19+93)%300,capacity:5}]
    }));
  }
  return Object.freeze({create,demo});
})();
if(typeof module!=="undefined")module.exports=ChronicleFactory;
