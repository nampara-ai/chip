"use strict";
const FoundryFactory=(()=>{
  const node=typeof module!=="undefined";
  const cell=node?require("./cell.js"):FoundryCell;
  const oracle=node?require("../../chronicle/app/factory.js"):ChronicleFactory;
  const history=node?require("../../chronicle/web/history.js"):ChronicleHistory;
  const limits=Object.freeze({records:8192,laneEntries:128,blocks:2000000,directCalls:1000000,lookups:12000000,bits:4096});
  const bound=1n<<BigInt(limits.bits);
  const gcd=(x,y)=>y?gcd(y,x%y):x;
  const lcm=(x,y)=>x/gcd(x,y)*y;
  const clock=x=>({period:BigInt(x.period),phase:BigInt(x.phase)});
  const next=(x,t)=>t+x.period-(t+x.phase)%x.period;
  function need(ok,msg){
    if(!ok)throw RangeError(msg);
  }
  function exact(n){
    need(typeof n==="bigint"&&n>=0n&&n<bound,"factory clock or counter range");
  }
  function create(spec){
    const base=oracle.create(spec),images=[],byName=new Map();
    function emit(kind,k=null){
      const name=k===null?kind:kind+"("+k+")";
      if(!byName.has(name)){
        const unit=cell.compile(kind,k);
        if(kind==="signal")need(unit.image.min===unit.image.max,"telemetry depends on bus");
        byName.set(name,unit);
        images.push(unit.image);
      }
      return byName.get(name);
    }
    const admit=emit("admit"),adjust=emit("adjust"),edge=emit("edge");
    const programs=base.config.map(c=>{
      const service=clock(c),signal=emit("signal",8);
      const lanes=c.lanes.map((lane,i)=>{
        const summary=[];
        for(let v=lane.capacity;v;v>>>=4)summary.push(emit("summary",v&15));
        return {...clock(lane),summary,signal:emit("signal",(2*i+1)&15),dispatch:emit("dispatch",(i+1)%c.lanes.length)};
      });
      const period=lanes.reduce((p,l)=>lcm(p,l.period),service.period);
      return {service,signal,lanes,period};
    });
    function trace(name,args){
      need(byName.has(name),"unknown ROM");
      return byName.get(name).trace(args);
    }
    function query(input,delta,watch,direct){
      exact(delta);
      const state=base.scalar(input,0n).state;
      exact(state.t);
      for(const s of state.cells)for(const n of [s.idle,...s.shipped,...s.blocked])exact(n);
      let end=state.t+delta,hit=null,lastCall=null;
      exact(end);
      const start=state.t;
      const work={blocks:0,repeatedCellTicks:0n,records:0,evictions:0,laneHits:0,reusedCalls:0,calls:0n,clocks:0n,steps:0,lookups:0};
      const callLimit=direct?limits.directCalls:limits.lookups;
      let materialized=0;
      function run(id,event){
        const {service,lanes,period,signal}=programs[id],s=state.cells[id],n=lanes.length;
        let now=start,dock=next(service,now),seen=!direct&&end-now>=period?new Map():null;
        const arrivals=lanes.map(l=>next(l,now));
        const selected=Array(n),full=Array(n);
        const cache=lanes.map(l=>!direct&&(end-start>=2n*l.period||end-start>=2n*service.period)?[]:null);
        let calls=0,clocks=0;
        function commit(){
          work.calls+=BigInt(calls);
          work.clocks+=BigInt(clocks);
        }
        function call(unit,lane,...inputs){
          need(++materialized<=callLimit,"factory routine budget exhausted");
          const row=direct?unit.run(inputs):unit.lookup(inputs);
          calls++;
          clocks+=row.cost;
          if(direct)work.steps+=row.cost;
          else work.lookups++;
          lastCall={t:now,cell:id,lane,name:unit.image.name,inputs};
          return row.result;
        }
        function summarize(i){
          let used=0,matched=1,q=s.q[i];
          for(const unit of lanes[i].summary){
            [used,matched]=call(unit,i,q&15,used,matched);
            q>>>=4;
          }
          full[i]=matched;
          return used;
        }
        function update(i,plus,minus){
          let q=0;
          for(let k=0;k<lanes[i].summary.length;k++){
            let digit;
            [digit,plus,minus]=call(adjust,i,(s.q[i]>>>(4*k))&15,plus,minus);
            q|=digit<<(4*k);
          }
          need(!plus&&!minus,"queue overflow");
          s.q[i]=q;
        }
        function transfer(i,serve,arrive){
          const bank=cache[i],take=selected[i];
          const key=8*s.q[i]+4*Number(serve)+2*Number(arrive)+take;
          const slot=key%limits.laneEntries;
          const old=bank?.[slot];
          if(old?.key===key){
            s.q[i]=old.q;
            calls+=old.calls;
            clocks+=old.clocks;
            work.laneHits++;
            work.reusedCalls+=old.calls;
            return old;
          }
          const priorCalls=calls,priorClocks=clocks;
          let accepted=0,blocked=0,rise=0;
          if(!serve)summarize(i);
          const before=full[i];
          if(arrive)[accepted,blocked]=call(admit,i,Number(s.enabled[i]),before,take);
          update(i,accepted,take);
          if(arrive){
            summarize(i);
            [rise]=call(edge,i,before,full[i]);
          }
          const result={key,q:s.q[i],blocked,rise,calls:calls-priorCalls,clocks:clocks-priorClocks};
          if(bank)bank[slot]=result;
          return result;
        }
        function repeat(){
          const key=[now%period,s.turn,...s.q].join("/");
          const old=seen.get(key);
          if(!old){
            if(seen.size===limits.records){
              work.evictions+=seen.size;
              seen.clear();
            }
            seen.set(key,{t:now,bus:s.bus,shipped:s.shipped.slice(),blocked:s.blocked.slice(),
              idle:s.idle,calls,clocks});
            work.records++;
            return;
          }
          seen=null;
          const span=now-old.t,copies=(end-now)/span;
          if(!copies)return;
          const jump=copies*span;
          now+=jump;
          dock+=jump;
          for(let i=0;i<n;i++){
            arrivals[i]+=jump;
            s.shipped[i]+=copies*(s.shipped[i]-old.shipped[i]);
            s.blocked[i]+=copies*(s.blocked[i]-old.blocked[i]);
          }
          s.idle+=copies*(s.idle-old.idle);
          s.bus=(s.bus+Number(copies%16n)*(s.bus-old.bus))&15;
          work.repeatedCellTicks+=jump;
          work.calls+=copies*BigInt(calls-old.calls);
          work.clocks+=copies*BigInt(clocks-old.clocks);
        }
        while(now<end){
          if(seen)repeat();
          let t=dock;
          for(const a of arrivals)if(a<t)t=a;
          if(t>end)break;
          now=t;
          need(++work.blocks<=limits.blocks,"factory event budget exhausted");
          const hits=event?[]:null;
          const serve=now===dock;
          selected.fill(0);
          if(serve){
            dock+=service.period;
            [s.bus]=call(signal,null,s.bus);
            const origin=s.turn;
            let claimed=0,idle=0;
            for(let j=0;j<n;j++){
              const i=(origin+j)%n;
              [selected[i],claimed,s.turn,idle]=call(lanes[i].dispatch,i,Number(s.packing),claimed,summarize(i),s.turn);
              if(selected[i]){
                s.shipped[i]++;
                if(event==="shipped")hits.push(i);
              }
            }
            s.idle+=BigInt(idle);
          }
          for(let i=0;i<n;i++){
            const arrive=arrivals[i]===now;
            if(!arrive&&!selected[i])continue;
            if(arrive){
              arrivals[i]+=lanes[i].period;
              [s.bus]=call(lanes[i].signal,i,s.bus);
            }
            const {blocked,rise}=transfer(i,serve,arrive);
            if(blocked)s.blocked[i]++;
            if(blocked&&event==="blocked"||rise&&event==="full")hits.push(i);
          }
          if(hits?.length){
            commit();
            return {t:now,event,cell:id,lanes:hits};
          }
        }
        commit();
        return null;
      }
      let watched=-1;
      if(watch!=null){
        const {cell:id,event}=watch;
        need(Number.isInteger(id)&&id>=0&&id<programs.length&&["blocked","full","shipped"].includes(event),"factory watch");
        watched=id;
        hit=run(id,event);
        if(hit)end=hit.t;
      }
      for(let i=0;i<programs.length;i++)if(i!==watched)run(i,null);
      state.t=end;
      for(const s of state.cells)for(const n of [s.idle,...s.shipped,...s.blocked])exact(n);
      return {state,hit,work,lastCall};
    }
    const advance=(s,n,w)=>query(s,n,w,false);
    return Object.freeze({config:base.config,initial:base.initial,edit:base.edit,scalar:base.scalar,
      images:Object.freeze(images),trace,advance,direct:(s,n,w)=>query(s,n,w,true),
      history:()=>history.create(base.initial(),(s,n)=>advance(s,n).state,base.edit)});
  }
  return Object.freeze({create,demo:oracle.demo,limits});
})();
if(typeof module!=="undefined")module.exports=FoundryFactory;
else globalThis.FoundryFactory=FoundryFactory;
