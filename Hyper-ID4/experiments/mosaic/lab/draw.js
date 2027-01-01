"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {compile}=require("../web/mosaic.js");
const names=["mixed","return","ties","translation","writes","selectors","ring","sparse"];
const serialize=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const total=a=>a.reduce((x,y)=>x+y,0);
function random(seed,index){
  let block=0,offset=32,bytes;
  return m=>{
    assert(Number.isInteger(m)&&m>0&&m<=65536);
    for(;;){
      if(offset===32){
        bytes=createHash("sha256").update(JSON.stringify(["mosaic-graph-1",seed,index,block++])).digest();
        offset=0;
      }
      const x=bytes.readUInt16LE(offset);offset+=2;
      if(x<65536-65536%m)return x%m;
    }
  };
}
function draw(seed,index){
  const r=random(seed,index),pick=a=>a[r(a.length)],bit=()=>!!r(2),list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const group=index%names.length,kind=names[group],nodes=[],wires=[];
  const t=(1n<<BigInt(54+r(270)))+BigInt(r(32768)),dt=BigInt(51+r(90)),mid=BigInt(1+r(Number(dt)-1));
  const clock=period=>({period,phase:r(period)});
  const next=(period,k)=>({period,phase:Number((period===k?0n:BigInt(period-k))+
    BigInt(period)-t%BigInt(period))%period});
  const cell=()=>({kind:"cell",config:{...clock(1+r(17)),lanes:list(1+r(4),()=>
    ({...clock(1+r(23)),capacity:pick([1,2,3,7,15,16,17,255,256,4096,65535])}))}});
  function machine(mode="general"){
    const width=1+r(4),n=1+r(5),regular=mode!=="general";
    const rows=list(n,i=>({next:regular?(i+1)%n:r(n),delay:mode==="fast"?1:1+r(9),
      emit:regular||bit(),matrix:list(width,j=>list(width+1,k=>
        !regular?r(16):k===width?(mode==="translation"?r(16):0):Number(k===j)))}));
    return {kind:"machine",width,rows};
  }
  const lane=i=>r(nodes[i].config.lanes.length);
  const jump=i=>({op:"goto",value:r(nodes[i].rows.length)});
  const payload=(i,op=pick(["set","xor","add"]))=>({op,digit:r(nodes[i].width),value:r(16)});
  const action=i=>nodes[i].kind==="machine"?(bit()?jump(i):payload(i)):
    pick([{op:"deliver",lane:lane(i)},{op:"feed",lane:lane(i),value:bit()},{op:"pack",value:bit()}]);
  const event=i=>nodes[i].kind==="machine"?"pulse":pick(["blocked","shipped","full"]);
  function wire(from,to,op=action(to),key=event(from),every=1){
    wires.push({from,to,action:op,event:key,every,phase:r(every)});
  }
  const pulse=(from,to,op,every=1)=>wire(from,to,op,"pulse",every);
  let watch;
  if(kind==="mixed"){
    nodes.push(cell(),machine(),...list(1+r(5),()=>bit()?cell():machine()));
    for(let j=0,n=nodes.length+r(13);j<n;j++){
      const i=r(nodes.length);
      wire(i,r(nodes.length),undefined,undefined,nodes[i].kind==="machine"?1+r(6):1);
    }
  }else if(kind==="return"){
    nodes.push(machine("fast"),cell(),machine(),cell());
    pulse(0,1,{op:"deliver",lane:lane(1)});
    wire(1,0,jump(0),"shipped");
    wire(1,3,{op:"deliver",lane:lane(3)},"shipped");
    wire(3,1,{op:"feed",lane:0,value:false},"blocked");
    pulse(0,1,{op:"feed",lane:0,value:true},1+r(4));
    wire(3,2,payload(2),"full");
    pulse(2,3,{op:"pack",value:bit()});
  }else if(kind==="ties"){
    const lanes=list(2+r(4),()=>({...next(1+r(13),1),capacity:1}));
    nodes.push({kind:"cell",config:{...clock(1+r(8)),lanes}},machine("fast"),cell());
    watch={node:0,event:bit()?"full":"blocked"};
    wire(0,2,{op:"deliver",lane:lane(2)},watch.event);
    pulse(1,0,{op:"feed",lane:lane(0),value:false});
    pulse(1,2,{op:"pack",value:bit()});
    pulse(1,0,{op:"deliver",lane:lane(0)});
  }else if(kind==="translation"){
    nodes.push(machine("fast"),machine("translation"),cell(),machine("translation"));
    for(const [i,j] of [[0,1],[3,1],[1,3],[1,1]]){
      pulse(i,j,{op:"add",digit:0,value:1+r(15)},i===0?1:1+r(7));
    }
    watch={node:2,event:event(2)};
  }else if(kind==="writes"){
    nodes.push(machine("fast"),machine("fast"),machine("identity"),cell());
    pulse(0,2,{op:"set",digit:0,value:r(16)});
    pulse(1,2,{op:"add",digit:0,value:1+r(15)});
    pulse(0,2,{op:"xor",digit:0,value:1+r(15)},1+r(5));
    pulse(0,3,{op:"pack",value:true});
    pulse(1,3,{op:"pack",value:false});
    wire(3,1,jump(1),"blocked");
  }else if(kind==="selectors"){
    nodes.push(machine("identity"),machine("identity"),cell(),machine(),cell());
    for(const j of [1,2,3,2,0])pulse(0,j,j===0?jump(0):action(j),2+r(12));
    pulse(1,0,jump(0),2+r(7));
    pulse(1,3,payload(3),2+r(6));
    watch={node:3,event:"pulse"};
  }else if(kind==="ring"){
    const n=2+r(3);
    nodes.push(...list(n,cell),machine("translation"));
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      wire(i,j,{op:"deliver",lane:lane(j)},"shipped");
      wire(i,i,{op:"pack",value:false},"blocked");
      pulse(n,i,{op:"pack",value:true},1+r(4));
      wire(i,n,payload(n),"full");
    }
  }else{
    const d=2+r(9);
    nodes.push({kind:"cell",config:{...next(d,d),lanes:list(2+r(3),()=>
      ({...next(3*d+1+r(31),1+r(2*d)),capacity:pick([1,2,16])}))}},
      machine("identity"),machine("identity"),cell());
    pulse(1,2,payload(2,"xor"),1+r(5));
    pulse(2,1,payload(1,"xor"),1+r(4));
    wire(0,3,{op:"deliver",lane:lane(3)},"shipped");
    pulse(1,3,{op:"feed",lane:lane(3),value:bit()},2+r(7));
    watch={node:0,event:event(0)};
  }
  if(!watch){const node=r(nodes.length);watch={node,event:event(node)}}
  const editId=r(nodes.length),cmd=action(editId);
  const ids=list(nodes.length,i=>i);
  for(let j=ids.length-1;j>0;j--){const i=r(j+1);[ids[i],ids[j]]=[ids[j],ids[i]]}
  const spec={nodes:ids.map(i=>nodes[i]),wires:wires.map(w=>({...w,from:ids.indexOf(w.from),to:ids.indexOf(w.to)}))};
  function initialize(state){
    const wide=()=>(BigInt(r(256))<<81n)+BigInt(r(2048));
    state.t=t;state.clocks=wide();state.calls=wide();
    state.counts=state.counts.map(wide);
    for(const [i,x] of state.parts.entries()){
      const node=spec.nodes[i];
      if(node.kind==="machine"){
        x.q=r(node.rows.length);x.age=r(node.rows[x.q].delay);x.x=x.x.map(()=>r(16));
        x.pulses=wide();x.rounds=x.pulses+wide();
      }else{
        x.turn=r(x.q.length);x.bus=r(16);x.idle=wide();x.shipped=x.shipped.map(wide);x.blocked=x.blocked.map(wide);
        if(kind==="ties"&&ids[i]===0){x.packing=false;x.q.fill(Number(watch.event==="blocked"));continue}
        if(kind==="sparse"&&ids[i]===0)continue;
        x.packing=kind==="return"||kind==="ring"||r(4)!==0;
        x.enabled=x.enabled.map(()=>r(5)!==0);
        x.q=node.config.lanes.map(l=>pick([0,1,l.capacity,r(l.capacity+1)]));
      }
    }
    return state;
  }
  return {spec,initialize,kind,dt,mid,watch:{...watch,node:ids.indexOf(watch.node)},edit:[ids.indexOf(editId),cmd]};
}
function edited(spec,s,[i,cmd]){
  const result=structuredClone(s),x=result.parts[i];
  const {op,lane,digit,value}=cmd;
  if(op==="pack")x.packing=value;
  if(op==="feed")x.enabled[lane]=value;
  if(op==="deliver"){
    if(x.q[lane]===spec.nodes[i].config.lanes[lane].capacity)x.blocked[lane]++;
    else x.q[lane]++;
  }
  if(op==="goto"){x.q=value;x.age=0}
  if(op==="set")x.x[digit]=value;
  if(op==="xor")x.x[digit]^=value;
  if(op==="add")x.x[digit]=(x.x[digit]+value)%16;
  return result;
}
function campaign(seed,n){
  assert(typeof seed==="string"&&seed.length>0&&Number.isInteger(n)&&n>0&&n<=10000);
  const digest=createHash("sha256"),record=v=>digest.update(serialize(v)+"\n");
  const stats={seed,n,cohorts:Object.fromEntries(names.map(k=>[k,0])),queries:0,comparisons:0,steps:0,
    hits:0,ties:0,predecessors:0,splits:0,edits:0,feedback:0,commuted:0,invalidations:0,proofPrefixes:0,
    localCuts:0,orderedCuts:0,localSpans:0,orderedSpans:0,eagerSpans:0};
  for(let i=0;i<n;i++){
    try{
      const {spec,kind,initialize,dt,mid,watch,edit}=draw(seed,i);
      const before=structuredClone(spec),local=compile(spec,{policy:i%3?"proof":"auto"});
      const ordered=compile(spec,{mode:"ordered",policy:"base"}),eager=compile(spec,{mode:"eager",policy:"base"});
      assert.deepEqual(spec,before);
      const start=initialize(local.initial()),proof=local.proof();
      stats.cohorts[kind]++;
      record([i,spec,start,dt,mid,watch,edit]);
      function same(result,want){
        assert.deepEqual(result.state,want.state);
        assert.deepEqual(result.hit,want.hit);
        stats.comparisons++;
      }
      function query(s,t,w=null){
        const saved=structuredClone([s,w]),want=local.direct(s,t,w);
        assert.equal(want.state.clocks-s.clocks,BigInt(want.work.steps));
        const a=local.advance(s,t,w),b=ordered.advance(s,t,w),c=eager.advance(s,t,w);
        for(const answer of [a,b,c])same(answer,want);
        assert.deepEqual([s,w],saved);
        const folded=proof.links.reduce((sum,x,j)=>x.type==="Accumulate"?sum+want.state.counts[j]-s.counts[j]:sum,0n);
        assert.equal(a.work.commuted,folded);
        assert.equal(b.work.commuted,0n);assert.equal(c.work.commuted,0n);
        assert(a.work.cuts<=b.work.cuts);assert.equal(b.work.cuts,c.work.cuts);
        assert(b.work.cuts>=want.work.cuts&&b.work.cuts<=want.work.cuts+Number(!!want.hit));
        assert(total(a.work.spans)<=total(b.work.spans)&&total(b.work.spans)<=total(c.work.spans));
        if(kind==="translation"&&!w){
          assert.equal(a.work.cuts,0);
          assert.equal(BigInt(b.work.cuts),t);
        }
        stats.commuted+=Number(folded);stats.invalidations+=a.work.invalidations;
        stats.proofPrefixes+=a.work.prefixes;
        stats.localCuts+=a.work.cuts;stats.orderedCuts+=b.work.cuts;
        stats.localSpans+=total(a.work.spans);stats.orderedSpans+=total(b.work.spans);stats.eagerSpans+=total(c.work.spans);
        stats.queries++;stats.steps+=want.work.steps;
        record([t,w,want.state,want.hit]);
        if(want.hit){
          stats.hits++;
          if(want.hit.lanes.length>1)stats.ties++;
          const prior=local.advance(s,want.hit.t-s.t-1n,w);
          assert.equal(prior.hit,null);
          same(local.advance(prior.state,1n,w),want);
          stats.predecessors++;
        }
        return want;
      }
      const whole=query(start,dt),watched=query(start,dt,watch);
      if(kind==="ties"){
        assert(watched.hit.lanes.length>=2&&watched.hit.t===start.t+1n);
        assert.equal(watched.state.counts[0],start.counts[0]+1n);
      }
      if(kind==="return"){
        assert(whole.state.counts[0]>start.counts[0]&&whole.state.counts[1]>start.counts[1]);
        stats.feedback++;
      }
      if(kind==="translation")assert(whole.state.counts[0]===start.counts[0]+dt&&proof.links[0].type==="Accumulate");
      if(kind==="writes")assert(proof.links[0].type==="Deliver"&&proof.links[1].type==="Deliver");
      const left=query(start,mid),right=local.advance(left.state,dt-mid);
      same(right,whole);stats.splits++;
      const snapshot=structuredClone(left.state),branch=local.edit(left.state,...edit);
      assert.deepEqual(left.state,snapshot);
      assert.deepEqual(branch,edited(spec,snapshot,edit));
      query(branch,dt-mid,watch);stats.edits++;
    }catch(e){
      console.error(serialize({seed,index:i,cohort:names[i%names.length]}));
      throw e;
    }
  }
  return {...stats,sha256:digest.digest("hex")};
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],Number(process.argv[3]??256))));
module.exports=Object.freeze({draw,campaign});
