"use strict";
const Host=require("../../chronicle/app/factory.js");
const History=require("../../chronicle/web/history.js");
const {cost,kernel}=require("./library.js").load();
const window=1n<<36n,limit=1n<<4096n;
const maxBlocks=2000000,maxRecords=8192;
const events=[null,"shipped","full","blocked"];
const min=(a,b)=>a<b?a:b;
const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a};
const due=(c,t)=>c.period-Number((t+BigInt(c.phase))%BigInt(c.period));
const guard=x=>{if(typeof x!=="bigint"||x<0n||x>=limit)throw RangeError("factory clock or counter range")};
function validate(state){
  guard(state.t);
  for(const s of state.cells){
    guard(s.idle);
    for(let i=0;i<s.q.length;i++){guard(s.shipped[i]);guard(s.blocked[i])}
  }
}
function period(c){
  let p=BigInt(c.period);
  for(const lane of c.lanes){
    const t=BigInt(lane.period);
    p=p/gcd(p,t)*t;
    if(p>window)break;
  }
  return p;
}
function create(spec,{projection=true}={}){
  if(typeof projection!=="boolean")throw RangeError("projection option");
  const host=Host.create(spec),{config,initial,edit,scalar}=host;
  const epochs=config.map(period);
  const io=new Float64Array(16+16*8),packet=Buffer.from(io.buffer);
  let old=null;
  const original=()=>old??=require("../../foundry/web/factory.js").create(config);
  function advance(input,delta,watch){
    guard(delta);
    const state=scalar(input,0n).state;
    validate(state);
    const start=state.t;
    let end=start+delta,hit=null,watched=-1;
    guard(end);
    const work={calls:0n,clocks:0n,blocks:0,repeatedCellTicks:0n,steps:0,windows:0,records:0,solo:0,rotation:0,sparse:0,bulk:0,terms:0};
    function run(id,event){
      const c=config[id],s=state.cells[id],n=s.q.length;
      let pos=start;
      if(end===pos)return null;
      const dt=end-start,epoch=epochs[id];
      const large=dt>BigInt(c.period)*4096n;
      const project=projection&&(large||dt>window);
      const calendar=epoch<=window&&dt>=2n*epoch&&dt>BigInt(c.period)*512n;
      const quantum=BigInt(c.period)*BigInt(n);
      let ramp=project&&(!calendar||epoch>BigInt(c.period)*512n)?quantum:0n;
      let seen=calendar?new Map():null,probe=project;
      while(pos<end){
        if(probe){
          const i=s.enabled.indexOf(true);
          const dormant=!s.packing||i<0&&!s.q.some(Boolean);
          const one=i>=0&&!s.enabled.some((v,j)=>i!==j&&(v||s.q[j]));
          const method=dormant?require("./bulk.js").bulk:one?require("./solo.js").solo:require("./rotate.js").rotate;
          let r=method(c,s,pos,end,event,cost);
          const isolated=!r;
          if(isolated)r=require("./sparse.js").sparse(c,s,pos,end,event,cost);
          if(r){
            work.clocks+=r.clocks;work.calls+=r.calls;work.terms+=r.terms;
            if(dormant)work.bulk++;
            else if(one)work.solo++;
            else if(isolated)work.sparse++;
            else work.rotation++;
            return r.lanes?{t:r.t,event,cell:id,lanes:r.lanes}:null;
          }
          probe=false;
        }
        if(!ramp&&seen&&pos+epoch<=end){
          const key=[s.turn,...s.q].join("/");
          const prev=seen.get(key);
          if(prev){
            const span=pos-prev.pos,copies=(end-pos)/span,skip=copies*span;
            work.repeatedCellTicks+=skip;
            work.calls+=(work.calls-prev.calls)*copies;
            work.clocks+=(work.clocks-prev.clocks)*copies;
            s.idle+=(s.idle-prev.idle)*copies;
            s.bus=(s.bus+Number(copies%16n)*(s.bus-prev.bus))&15;
            for(let i=0;i<n;i++){
              s.shipped[i]+=(s.shipped[i]-prev.shipped[i])*copies;
              s.blocked[i]+=(s.blocked[i]-prev.blocked[i])*copies;
            }
            pos+=skip;seen=null;
            if(pos===end)break;
          }else if(seen.size===maxRecords)seen=null;
          else{
            seen.set(key,{pos,shipped:s.shipped.slice(),blocked:s.blocked.slice(),bus:s.bus,
              idle:s.idle,calls:work.calls,clocks:work.clocks});
            work.records++;
          }
        }
        const span=min(end-pos,ramp|| (seen?epoch:window));
        if(ramp){
          probe=true;
          ramp=calendar||ramp>=window?0n:min(4n*ramp,window);
        }
        io[0]=n;io[1]=c.period;io[2]=due(c,pos);io[3]=Number(span);io[4]=s.turn;
        io[5]=s.bus;io[6]=+s.packing;io[7]=events.indexOf(event);io[8]=maxBlocks-work.blocks;
        for(let i=0,j=16;i<n;i++,j+=8){
          const l=c.lanes[i];
          io[j]=l.period;io[j+1]=due(l,pos);io[j+2]=l.capacity;io[j+3]=s.q[i];io[j+4]=+s.enabled[i];
        }
        try{kernel(packet)}
        catch(e){
          if(e.message==="event budget exhausted")throw RangeError(e.message);
          throw e;
        }
        work.windows++;
        work.calls+=BigInt(io[11]);work.clocks+=BigInt(io[12]);work.blocks+=io[13];
        s.turn=io[4];s.bus=io[5];s.idle+=BigInt(io[8]);
        const lanes=io[10]?[]:null;
        for(let i=0,j=16;i<n;i++,j+=8){
          s.q[i]=io[j+3];
          s.shipped[i]+=BigInt(io[j+5]);s.blocked[i]+=BigInt(io[j+6]);
          if(io[10]&(1<<i))lanes.push(i);
        }
        pos+=BigInt(io[9]);
        if(lanes)return {t:pos,cell:id,event,lanes};
        if(io[9]!==Number(span))throw Error("partial schedule");
      }
      return null;
    }
    if(watch!=null){
      const {cell,event}=watch;
      if(!Number.isInteger(cell)||cell<0||cell>=config.length||events.indexOf(event)<1)throw RangeError("factory watch");
      watched=cell;hit=run(cell,event);
      if(hit)end=hit.t;
    }
    for(let i=0;i<config.length;i++)if(i!==watched)run(i,null);
    state.t=end;
    validate(state);
    return {state,hit,work,lastCall:null};
  }
  return Object.freeze({config,initial,edit,advance,scalar,direct:(...args)=>original().direct(...args),
    get images(){return original().images},trace:(...args)=>original().trace(...args),
    history:()=>History.create(initial(),(s,n)=>advance(s,n).state,edit)});
}
module.exports=Object.freeze({create,demo:Host.demo});
