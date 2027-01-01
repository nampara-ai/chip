"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const M=require("../../mosaic/web/mosaic.js");
const S=require("../web/strata.js");
const groups=["mixed","residues","tied","repeat","writes","carries","branches","distant"];
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const encode=x=>JSON.stringify(x,(_,n)=>typeof n==="bigint"?String(n)+"n":n);
const mod=(n,m)=>Number((n%BigInt(m)+BigInt(m))%BigInt(m));
const nonnegative=x=>typeof x==="bigint"&&x>=0n;
function stream(seed,index){
  let k=0,b=Buffer.alloc(0);
  return n=>{
    assert(Number.isSafeInteger(n)&&n>=1&&n<=1000000000);
    for(;;){
      if(!b.length)b=createHash("sha256").update(encode(["strata-1",seed,index,k++])).digest();
      const v=b.readUInt32LE();
      b=b.subarray(4);
      if(v<4294967296-4294967296%n)return v%n;
    }
  };
}
function draw(seed,index){
  const r=stream(seed,index),pick=a=>a[r(a.length)],bit=()=>!!r(2);
  const shuffle=a=>{
    for(let i=a.length-1;i>0;i--){
      const j=r(i+1);[a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  const group=groups[index%groups.length],nodes=[],wires=[];
  const t=BigInt(r(1000000000)),dt=BigInt(128+r(129)),mid=1n+BigInt(r(Number(dt-1n)));
  const timer=(p,d=1+r(p))=>({period:p,phase:mod(-t-BigInt(d),p)});
  const lane=(p,c,d)=>({...timer(p,d),capacity:c});
  const cell=(dock,lanes)=>({kind:"cell",config:{...dock,lanes}});
  const sorter=()=>cell(timer(2+r(17)),seq(1+r(3),()=>lane(2+r(17),pick([1,2,4,15,16,17,255,256,4096,65535]))));
  const matrix=(width,random=true)=>seq(width,i=>seq(width+1,j=>random?r(16):Number(i===j)));
  const machine=(width=r(5),rows=2+r(4))=>({kind:"machine",width,
    rows:seq(rows,()=>({delay:1+r(13),next:r(rows),emit:bit(),matrix:matrix(width)}))});
  const beat=(delay,width=0,emit=true)=>({kind:"machine",width,rows:[{delay,next:0,emit,matrix:matrix(width,false)}]});
  const isCell=i=>nodes[i].kind==="cell";
  const key=i=>isCell(i)?pick(["shipped","full","blocked"]):"pulse";
  const digit=(op,value,j=0)=>({op,digit:j,value});
  const jump=value=>({op:"goto",value});
  const deliver=lane=>({op:"deliver",lane});
  const pack=value=>({op:"pack",value});
  const cmd=i=>{
    const x=nodes[i];
    if(isCell(i)){
      const j=r(x.config.lanes.length);
      return pick([pack(bit()),deliver(j),{op:"feed",lane:j,value:bit()}]);
    }
    return !x.width||bit()?jump(r(x.rows.length)):digit(pick(["set","xor","add"]),r(16),r(x.width));
  };
  const add=(from,to,action,every=1,event=key(from))=>wires.push({from,to,action,every,event,phase:r(every)});
  let watch,patch=()=>{};
  switch(group){
    case "mixed":{
      nodes.push(sorter(),machine(),...seq(1+r(5),()=>bit()?machine():sorter()));
      for(let i=0,n=3+r(21);i<n;i++){
        const from=r(nodes.length),to=r(nodes.length);
        add(from,to,cmd(to),isCell(from)?1:1+r(9));
      }
      break;
    }
    case "residues":{
      const d=999999900+r(101),at=51+r(64);
      nodes.push(beat(1),beat(1,1),beat(1,0,false));
      add(0,1,digit("add",1+r(15)),d);
      add(0,1,digit("xor",1+r(15)),2+r(3));
      add(1,1,digit("add",4),7);
      const phase=wires[0].phase;
      patch=s=>{
        const x=s.parts[0];
        x.pulses=BigInt(mod(-BigInt(at+phase),d));
        x.rounds=x.pulses+10n;
      };
      watch={node:2,event:"pulse"};
      break;
    }
    case "tied":{
      const at=1+r(12),full=bit(),m=2+r(4);
      const lanes=seq(m,()=>lane(at+1+r(14),pick([1,2,16,256]),at));
      nodes.push(cell(timer(1+r(8)),lanes),beat(at),sorter(),beat(1,2));
      watch={node:0,event:full?"full":"blocked"};
      add(0,2,deliver(0),1,watch.event);
      add(0,3,digit("set",r(16)),1,watch.event);
      add(1,0,pack(true));
      add(1,3,digit("add",1+r(15)));
      patch=s=>{
        const x=s.parts[0];
        x.enabled.fill(true);x.packing=false;
        x.q=lanes.map(l=>l.capacity-Number(full));
        s.parts[1].age=0;
      };
      break;
    }
    case "repeat":{
      const d=1+r(3);
      nodes.push(beat(1),cell(timer(1),[lane(1,pick([1,2,4]))]),beat(1,1));
      add(0,1,deliver(0),d);
      add(1,2,digit("set",r(16)),1,"shipped");
      add(2,0,jump(0));
      patch=s=>{s.parts[1].enabled.fill(true);s.parts[1].packing=true};
      watch={node:1,event:"full"};
      break;
    }
    case "writes":{
      nodes.push(beat(1),beat(1),machine(3),sorter());
      for(let i=0;i<4;i++){
        const j=i%2;
        add(j,2,digit("add",1+r(15)));
        add(j,2,digit("set",r(16)));
        add(j,2,digit("xor",1+r(15)),1+r(5));
        add(j,3,pack(Boolean(j)));
        add(j,2,jump(r(nodes[2].rows.length)),1+r(2));
      }
      add(3,2,digit("set",r(16)),1,"blocked");
      break;
    }
    case "carries":{
      const k=pick([16,256,4096]),m=2+r(3);
      const lanes=seq(m,()=>lane(2+r(9),k+r(4)));
      nodes.push(cell(timer(1+r(4)),lanes),sorter(),beat(1+r(5),1));
      add(0,1,deliver(0),1,"shipped");
      add(1,0,deliver(r(m)),1,"shipped");
      add(0,2,digit("add",1),1,"blocked");
      add(2,0,{op:"feed",lane:r(m),value:bit()},2+r(5));
      patch=s=>{
        const x=s.parts[0];
        x.packing=true;x.enabled.fill(true);
        x.q=x.q.map(()=>k-r(4));
      };
      watch={node:0,event:bit()?"blocked":"full"};
      break;
    }
    case "branches":{
      const stage=()=>({kind:"machine",width:2,rows:[
        {next:0,delay:2+r(3),emit:true,matrix:matrix(2)},
        {next:0,delay:1+r(2),emit:bit(),matrix:matrix(2)}
      ]});
      nodes.push(beat(2+r(3)),beat(2+r(3)),stage(),stage(),stage(),stage());
      for(let i=0;i<2;i++){
        add(i,i+2,jump(1),1+r(3));
        add(i+2,4,digit(i?"add":"set",1+r(15)),1+r(3));
        add(i+2,4,jump(i),2+r(3));
      }
      add(4,5,jump(1),1+r(3));
      add(0,5,digit("add",1+r(15),1),2+r(3));
      watch={node:5,event:"pulse"};
      break;
    }
    case "distant":{
      const n=()=>1000000000-r(200);
      const at=21+r(62);
      nodes.push(cell(timer(n(),at),[lane(n(),65535,at),lane(n(),16,at)]),beat(n(),3),beat(2));
      add(1,0,deliver(1));
      add(0,1,digit("xor",3),1,"shipped");
      add(2,1,digit("add",2),3);
      watch={node:0,event:"shipped"};
      patch=s=>{
        s.parts[1].age=nodes[1].rows[0].delay-at;
        s.parts[0].q[0]=1;s.parts[0].packing=true;
      };
      break;
    }
  }
  shuffle(wires);
  const spec={nodes,wires},state=M.compile(spec).initial();
  state.t=t;
  state.calls=BigInt(r(10000));state.clocks=BigInt(r(10000));
  state.counts=state.counts.map(()=>BigInt(r(1000)));
  for(const [i,x] of state.parts.entries()){
    const n=nodes[i];
    if(isCell(i)){
      x.q=n.config.lanes.map(l=>pick([0,l.capacity,r(l.capacity+1)]));
      x.idle=BigInt(r(100));x.packing=bit();x.turn=r(x.q.length);
      x.bus=r(16);x.enabled=x.enabled.map(()=>bit());
      x.shipped=x.shipped.map(()=>BigInt(r(100)));
      x.blocked=x.blocked.map(()=>BigInt(r(100)));
    }else{
      x.q=r(n.rows.length);x.age=r(n.rows[x.q].delay);
      x.x=x.x.map(()=>r(16));x.pulses=BigInt(r(100));
      x.rounds=x.pulses+BigInt(r(100));
    }
  }
  patch(state);
  if(!watch){const node=r(nodes.length);watch={node,event:key(node)}}
  const target=r(nodes.length),edit=[target,cmd(target)];
  const permutation=shuffle(seq(nodes.length,i=>i));
  const offset=()=> (1n<<BigInt(pick([65,119,257,1001,4093])))+BigInt(r(999999999));
  const shift={t:offset(),parts:nodes.map(offset),counts:wires.map(offset),calls:offset(),clocks:offset()};
  return {spec,state,group,dt,mid,watch,edit,permutation,shift};
}
function translate({spec,permutation,shift}){
  const id=i=>permutation[i],relocate=a=>{
    const result=[];
    a.forEach((x,i)=>{result[id(i)]=x});
    return result;
  };
  const {nodes,wires}=structuredClone(spec);
  for(const x of nodes)if(x.kind==="cell"){
    for(const c of [x.config,...x.config.lanes])c.phase=mod(BigInt(c.phase)-shift.t,c.period);
  }
  for(const w of wires){
    w.phase=mod(BigInt(w.phase)-shift.parts[w.from],w.every);
    w.from=id(w.from);w.to=id(w.to);
  }
  function state(s){
    const v=structuredClone(s);
    v.t+=shift.t;v.calls+=shift.calls;v.clocks+=shift.clocks;
    v.counts=v.counts.map((x,i)=>x+shift.counts[i]);
    v.parts=relocate(v.parts.map((x,i)=>{
      const k=shift.parts[i];
      if(x.x){x.rounds+=k;x.pulses+=k}
      else{
        x.idle+=k;x.shipped=x.shipped.map(y=>y+k);x.blocked=x.blocked.map(y=>y+k);
      }
      return x;
    }));
    return v;
  }
  return {spec:{nodes:relocate(nodes),wires},state,id,
    observation:a=>({state:state(a.state),hit:a.hit&&{...a.hit,node:id(a.hit.node),t:a.hit.t+shift.t}})};
}
function campaign(seed,n){
  assert(typeof seed==="string"&&seed.length&&Number.isInteger(n)&&n>0&&n<=4096);
  const inputs=createHash("sha256"),outputs=createHash("sha256");
  const stats={seed,n,groups:Object.fromEntries(groups.map(x=>[x,0])),queries:0,steps:0,comparisons:0,
    accepted:0,declined:0,hits:0,misses:0,ties:0,predecessors:0,splits:0,edits:0,jumps:0,skipped:0};
  const equal=(a,b)=>{
    assert.deepEqual(a.state,b.state);assert.deepEqual(a.hit,b.hit);
    stats.comparisons++;
  };
  for(let index=0;index<n;index++){
    try{
      const input=draw(seed,index);
      const {spec,state,group,dt,mid,watch,edit}=input;
      const transform=translate(input),wide=transform.state(state);
      inputs.update(encode([input,transform.spec,wide])+"\n");
      const original=M.compile(spec),ref=M.compile(transform.spec);
      const declaration=structuredClone(transform.spec);
      const p=S.compile(declaration);
      assert.deepEqual(declaration,transform.spec);
      const old=structuredClone(wide);
      const adaptive=p.session({uses:5}),g=p.hierarchy(wide);
      assert.deepEqual(wide,old);
      const accepted=g.info().accepted;
      assert.equal(typeof accepted,"boolean");
      if(accepted)stats.accepted++;
      else stats.declined++;
      stats.groups[group]++;
      function query(start,span,w=null){
        const s=transform.state(start);
        const wx=w?{node:transform.id(w.node),event:w.event}:null;
        const before=structuredClone([s,wx]);
        const r=original.direct(start,span,w);
        const want=transform.observation(r);
        const literal=ref.direct(s,span,wx);
        equal(literal,want);
        assert.equal(literal.work.steps,r.work.steps);
        assert.equal(want.state.clocks-s.clocks,BigInt(literal.work.steps));
        stats.steps+=literal.work.steps+r.work.steps;
        const direct=p.native(s,span,wx);
        equal(direct,want);
        assert.equal(direct.work.skipped,0n);
        const orbit=p.orbit(s,span,wx);
        equal(orbit,want);
        const jumped=orbit.work.skipped;
        assert(nonnegative(jumped)&&jumped<=want.state.t-s.t);
        if(jumped>0n){stats.jumps++;stats.skipped+=Number(jumped)}
        equal(g.advance(s,span,wx),want);
        equal(adaptive.advance(s,span,wx),want);
        equal(p.advance(s,span,wx),want);
        assert.deepEqual([s,wx],before);
        stats.queries++;
        outputs.update(encode([index,span,wx,want])+"\n");
        return r;
      }
      const whole=query(state,dt),observed=query(state,dt,watch);
      if(group==="tied"){
        assert.equal(observed.hit.lanes.length,state.parts[watch.node].q.length);
        assert.deepEqual(observed.hit.lanes,seq(observed.hit.lanes.length,i=>i));
      }
      if(group==="residues"){
        const j=spec.wires.findIndex(w=>w.every>999999000);
        assert.equal(whole.state.counts[j]-state.counts[j],1n);
      }
      if(observed.hit){
        stats.hits++;
        if(observed.hit.lanes.length>1)stats.ties++;
        const pre=query(state,observed.hit.t-state.t-1n,watch);
        assert.equal(pre.hit,null);
        const post=query(pre.state,1n,watch);
        assert.deepEqual([post.state,post.hit],[observed.state,observed.hit]);
        stats.predecessors++;
      }else{
        assert.deepEqual(whole.state,observed.state);
        stats.misses++;
      }
      const prefix=query(state,mid),suffix=query(prefix.state,dt-mid);
      assert.deepEqual(suffix.state,whole.state);
      stats.splits++;
      const changed=original.edit(prefix.state,...edit);
      const edited=p.edit(transform.state(prefix.state),transform.id(edit[0]),edit[1]);
      assert.deepEqual(edited,transform.state(changed));
      query(changed,dt-mid,index%3===1?watch:null);
      stats.edits++;
      assert.deepEqual(p.initial(),ref.initial());
      assert.deepEqual(wide,old);
    }catch(e){
      console.error(encode({seed,index,group:groups[index%groups.length]}));
      throw e;
    }
  }
  return {...stats,inputSHA256:inputs.digest("hex"),observationSHA256:outputs.digest("hex")};
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2],Number(process.argv[3]??256))));
module.exports=Object.freeze({draw,translate,campaign});
