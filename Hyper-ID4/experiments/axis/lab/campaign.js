"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const L=require("../../lattice/web/lattice.js");
const list=(n,fn=i=>i)=>Array.from({length:n},(_,i)=>fn(i));
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v)+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const kinds=["mixed","tied","driver","torsion","singular","connected"];
const masks=list(16).filter(b=>list(16).some(x=>((x^b)-b-x*((1^b)-b))%16));
const prime=n=>!list(Math.floor(Math.sqrt(n))-1,j=>j+2).some(d=>n%d===0);
const short=list(51,i=>i+47).filter(prime),sparse=list(751,i=>i+2050).filter(prime);
const dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0)&15;
const sub=(x,y)=>x.map((v,i)=>(v-y[i])&15);
function inverse(P){
  const n=P.length;
  const M=P.map((r,i)=>r.concat(list(n,j=>+(i===j))));
  for(let i=0;i<n;i++){
    const j=M.findIndex((r,k)=>k>=i&&r[i]%2);
    assert(j>=0);
    [M[i],M[j]]=[M[j],M[i]];
    const k=list(16).find(x=>x*M[i][i]%16===1);
    M[i]=M[i].map(x=>x*k%16);
    for(let j=0;j<n;j++)if(i!==j)M[j]=M[j].map((x,c)=>(x-M[j][i]*M[i][c])&15);
  }
  return M.map(r=>r.slice(n));
}
function hidden(seed,index){
  let nonce=0;
  const draw=n=>parseInt(hash(["axis-blind-v1",seed,index,nonce++]).slice(0,8),16)%n;
  const pick=a=>a[draw(a.length)],digit=()=>draw(16),odd=()=>2*draw(8)+1;
  const shuffle=a=>{
    for(let i=a.length;i>1;){
      const j=draw(i--);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  const kind=kinds[Math.floor(index/8)];
  const sizes=kind==="torsion"?[2,2,2,2]:kind==="driver"?pick([[2,2,2,2],[2,2,2,2,3]]):
    kind==="singular"?[2,2,3,3]:pick([[2,2,2,2],[3,3,3,3],[2,2,2,2,2,2],[2,2,2,2,3]]);
  const n=sizes.length,driver=kind==="driver"?n:-1;
  const ports=n+Number(driver>=0),width=sizes.reduce((a,b)=>a+b,ports-n);
  assert((width-ports)%2===0);
  let next=ports;
  const groups=sizes.map((m,g)=>[g,...list(m-1,()=>next++)]);
  const place=shuffle(list(width));
  const P=place.map(i=>list(width,j=>Math.min(i,j)<ports?+(i===j):2*draw(8)+Number(i!==j)));
  const Q=inverse(P),bias=place.map(i=>i<ports?0:digit());
  const encode=y=>P.map((r,i)=>(bias[i]+dot(r,y))%16);
  const decode=x=>Q.map(r=>dot(r,sub(x,bias)));
  for(let j=0;j<=width;j++){
    const e=list(width,i=>+(j===i));
    assert.deepEqual(decode(encode(e)),e);
    assert.deepEqual(encode(decode(e)),e);
  }
  const R=kind==="connected"?pick([1,2,3].filter(r=>r===1||n%r!==0)):1+draw(3);
  const latent=list(R,()=>{
    const M=list(width,()=>Array(width+1).fill(0));
    groups.forEach((ids,g)=>{
      for(const i of ids){
        for(const j of ids)M[i][j]=digit();
        M[i][width]=digit();
        if(driver>=0)M[i][driver]=odd();
      }
      for(let j=1;j<ids.length;j++){
        M[g][ids[j]]=j===1?odd():2*draw(8);
        M[ids[j]][g]=j===1?odd():2*draw(8);
      }
      if(kind==="connected")M[g][(g+1)%n]=odd();
      if(!g&&kind==="singular"){
        M[g][g]=2*draw(8);
        M[ids[1]][g]=2*odd()%16;
      }
    });
    if(driver>=0){M[driver][driver]=odd();M[driver][width]=digit()}
    return M;
  });
  const rows=latent.map((M,i)=>{
    const move=x=>{
      const u=decode(x).concat(1);
      return encode(M.map(r=>dot(r,u)));
    };
    const zero=move(Array(width).fill(0));
    const columns=list(width,j=>sub(move(list(width,k=>+(k===j))),zero));
    const matrix=zero.map((v,j)=>columns.map(a=>a[j]).concat(v));
    for(let g=0;g<n;g++){
      const reachable=new Set([place.indexOf(g)]);
      for(const j of reachable)for(let k=0;k<width;k++)if(matrix[k][j])reachable.add(k);
      assert.equal(reachable.size,width-Number(driver>=0));
    }
    return {matrix,next:(i+1)%R,delay:1+draw(6),emit:i===R-1};
  });
  const t=(1n<<BigInt(65+draw(529)))+BigInt(draw(199));
  const pulses=t+BigInt(draw(293)),q=draw(R);
  const part={x:list(width,digit),q,age:draw(rows[q].delay),pulses,rounds:3n*t};
  const pool=kind==="driver"||index%4===0?short:sparse;
  const moduli=shuffle(pool.slice(0,n*4)).slice(0,n),tie=2+draw(8);
  const wires=[];
  function link(g,op,value,every,ordinal){
    const h=Number((pulses+BigInt(ordinal))%BigInt(every));
    wires.push({from:0,to:0,event:"pulse",every,phase:(every-h)%every,action:{op,value,digit:place.indexOf(g)}});
  }
  for(const [g,d] of moduli.entries()){
    const first=g<2?tie:1+draw(d);
    const shift=pick([4,8,12]);
    const choices=kind==="torsion"?masks.filter(b=>list(16).every(x=>(((x+shift)^b)-(x^b)-shift)%16===0)):
      kind==="connected"||kind==="singular"?masks.filter(b=>b%2):masks;
    link(g,"xor",pick(choices),d,first);
    if(kind==="tied")link(g,"set",digit(),d,first);
    if(kind==="torsion")link(g,"add",shift,d*(262145+draw(65536)),first);
  }
  if(driver>=0)link(driver,"add",odd(),1,1);
  shuffle(wires);
  const start={t,counts:wires.map(()=>t+BigInt(draw(97))),calls:t+11n,clocks:t*5n,parts:[part]};
  const spec={nodes:[{kind:"machine",width,rows}],wires};
  const wide=(1n<<BigInt(index%3?91+draw(4005):4095))+BigInt(draw(199999));
  return {spec,start,kind,latent,place,groups,driver,P,bias,moduli,tie,wide,decode,encode};
}
function literal(spec,s,dt,watch){
  assert(dt<=5000n);
  const state=structuredClone(s),p=state.parts[0];
  while(state.t<s.t+dt){
    state.t++;
    const row=spec.nodes[0].rows[p.q];
    if(++p.age!==row.delay)continue;
    const x=p.x.concat(1);
    p.x=row.matrix.map(r=>r.reduce((a,v,j)=>a+v*x[j],0)%16);
    p.q=row.next;p.age=0;p.rounds++;
    if(!row.emit)continue;
    p.pulses++;
    for(const [j,w] of spec.wires.entries()){
      if((p.pulses+BigInt(w.phase))%BigInt(w.every))continue;
      state.counts[j]++;
      const {digit,op,value}=w.action;
      if(op==="set")p.x[digit]=value;
      else if(op==="xor")p.x[digit]^=value;
      else if(op==="add")p.x[digit]=(p.x[digit]+value)%16;
      else assert.fail();
    }
    if(watch)return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}
function repeat(x,n,step){
  const seen=new Map(),path=[];
  for(let i=0;BigInt(i)<n;i++){
    const key=x.join(".");
    if(seen.has(key)){
      const a=seen.get(key);
      return path[a+Number((n-BigInt(a))%BigInt(i-a))];
    }
    assert(i<16**x.length);
    path.push(x);
    seen.set(key,i);
    x=step(x);
  }
  return x;
}
function local(c,g){
  const {latent,place,spec,groups,driver}=c;
  const ids=driver<0?groups[g]:[...groups[g],driver];
  const w=ids.length,R=latent.length,D=spec.nodes[0].width;
  const active=spec.wires.filter(a=>place[a.action.digit]===g);
  const common=spec.wires.find(a=>place[a.action.digit]===driver);
  const k=BigInt(Math.min(...active.map(a=>a.every))),h=BigInt(Math.max(...active.map(a=>a.every)));
  assert.equal(h%k,0n);
  assert(active.every(a=>(a.phase-active[0].phase)%Number(k)===0));
  const rows=latent.map(M=>ids.map(i=>{
    for(let j=0;j<D;j++)if(!ids.includes(j))assert.equal(M[i][j],0);
    return ids.map(j=>M[i][j]).concat(M[i][D]);
  }));
  function run(x,from=0,to=R){
    for(let i=from;i<to;i++)x=rows[i].map(r=>{
      let v=r[w];
      for(let j=0;j<w;j++)v+=x[j]*r[j];
      return v&15;
    });
    if(common&&to===R)x[w-1]=(x[w-1]+common.action.value)&15;
    return x;
  }
  function apply(x,all){
    const y=x.slice();
    for(const a of active){
      if(!all&&BigInt(a.every)!==k)continue;
      const {op,value}=a.action;
      if(op==="set")y[0]=value;
      else if(op==="xor")y[0]^=value;
      else {assert.equal(op,"add");y[0]=(y[0]+value)&15}
    }
    return y;
  }
  function gap(x,n){
    if(n>256)return repeat(x,BigInt(n),v=>run(v));
    for(let i=0;i<n;i++)x=run(x);
    return x;
  }
  const steps=new Map();
  function next(x,all){
    const key=x.join(".");
    if(!steps.has(key))steps.set(key,gap(x,Number(k)));
    return apply(steps.get(key),all);
  }
  const normal=x=>next(x,false),rare=x=>next(x,true);
  function query(input,p,events,q){
    let x=ids.map(j=>input[j]);
    if(!events)return run(x,p.q,q);
    x=run(x,p.q);
    const due=d=>d-(p.pulses+BigInt(active.find(a=>BigInt(a.every)===d).phase))%d;
    const first=due(k),special=due(h);
    if(events<first)return run(gap(x,Number(events-1n)),0,q);
    x=apply(gap(x,Number(first-1n)),first===special);
    const n=(events-first)/k,u=h/k,b=(special-first)/k||u;
    if(n<b)x=repeat(x,n,normal);
    else{
      x=rare(repeat(x,b-1n,normal));
      x=repeat(x,(n-b)/u,v=>rare(repeat(v,u-1n,normal)));
      x=repeat(x,(n-b)%u,normal);
    }
    return run(gap(x,Number((events-first)%k)),0,q);
  }
  return {query,ids};
}
function clock(c){
  const rows=c.spec.nodes[0].rows,R=rows.length,prefix=[0n];
  for(const r of rows)prefix.push(prefix.at(-1)+BigInt(r.delay));
  const period=prefix[R],offset=p=>prefix[p.q]+BigInt(p.age);
  const arrival=n=>BigInt(n)*period-offset(c.start.parts[0]);
  function span(s,t){
    const p=s.parts[0],u=offset(p)+t;
    const events=u/period;
    const q=prefix.findLastIndex(t=>t<=u%period);
    const age=Number(u%period-prefix[q]);
    return {events,q,age,steps:events*BigInt(R)+BigInt(q-p.q)};
  }
  return {arrival,span};
}
function projector(c){
  assert.notEqual(c.kind,"connected");
  const groups=c.groups.map((_,g)=>local(c,g));
  const {span}=clock(c);
  return function project(s,t){
    const state=structuredClone(s),p=s.parts[0];
    state.t+=t;
    const {events,q,age,steps}=span(s,t);
    state.counts=c.spec.wires.map((w,j)=>{
      const d=BigInt(w.every),v=p.pulses+BigInt(w.phase);
      return s.counts[j]+(v+events)/d-v/d;
    });
    const input=c.decode(p.x),out=Array(input.length).fill(null);
    for(const {query,ids} of groups){
      const answer=query(input,p,events,q);
      ids.forEach((j,i)=>{
        if(out[j]!==null)assert.equal(out[j],answer[i]);
        out[j]=answer[i];
      });
    }
    assert(out.every(Number.isInteger));
    state.parts[0]={q,age,rounds:p.rounds+steps,pulses:p.pulses+events,x:c.encode(out)};
    return {state,hit:null};
  };
}
function checkSpaces(c,record){
  const {place,groups,latent,driver,start}=c,p=start.parts[0],w=place.length,R=latent.length;
  const stages=p.age?1:R,arrival=(R-p.q)%stages;
  assert.equal(record.stages,stages);
  assert.deepEqual(record.spaces.map(r=>place[r.digit]).sort(),list(groups.length+Number(driver>=0)));
  const key=v=>v.reduce((a,b)=>16*a+b,0);
  let checks=0,total=0;
  for(const first of record.spaces){
    assert.deepEqual(first.at,[arrival]);
    const g=place[first.digit];
    if(g===driver)continue;
    const ids=groups[g],sets=list(stages,()=>new Map([[0,ids.map(()=>0)]]));
    function add(set,v){
      if(set.has(key(v)))return false;
      const before=[...set.values()];
      for(let j=1;j<16&&!set.has(key(v.map(u=>j*u&15)));j++){
        for(const x of before){
          const y=v.map((u,k)=>(j*u+x[k])&15);
          set.set(key(y),y);
        }
      }
      return true;
    }
    add(sets[arrival],ids.map((_,j)=>+(j===0)));
    let changed=true;
    while(changed){
      changed=false;
      for(let i=0;i<R;i++){
        const M=latent[(p.q+i)%R],dest=sets[(i+1)%stages];
        for(const x of sets[i%stages].values()){
          const y=ids.map(j=>ids.reduce((a,k,v)=>a+M[j][k]*x[v],0)&15);
          if(add(dest,y))changed=true;
        }
      }
    }
    const spaces=[first,...first.rest];
    assert.equal(spaces.length,stages);
    for(const [j,{Q,inverse,diag}] of spaces.entries()){
      assert.equal(diag.length,w);
      assert(diag.every(d=>[1,2,4,8,16].includes(d)));
      const cardinality=diag.reduce((n,d)=>n*BigInt(16/d),1n);
      assert.equal(cardinality,BigInt(sets[j].size),"wrong module size");
      const zero=c.decode(Array(w).fill(0));
      for(let k=0;k<w;k++){
        const col=inverse.map(r=>r[k]);
        assert.deepEqual(Q.map(r=>dot(r,col)),list(w,h=>+(k===h)));
        const perturbation=sub(c.decode(col.map(x=>x*diag[k]&15)),zero);
        assert(perturbation.every((v,h)=>!v||ids.includes(h)));
        assert(sets[j].has(key(ids.map(h=>perturbation[h]))));
      }
      checks++;
      total+=sets[j].size;
    }
  }
  return {checks,total};
}
function exercise(A,c,row){
  const {kind,spec,start,wide,place,latent}=c,part=start.parts[0],node=spec.nodes[0];
  const {arrival}=clock(c),watch={node:0,event:"pulse"};
  const positive=kind!=="connected",project=positive?projector(c):null;
  const digest=createHash("sha256"),log=o=>digest.update(json(o));
  const p=A.compile(structuredClone(spec)),law=p.feedback(structuredClone(start)),info=law.info();
  row.accepted=info.accepted;
  row.reason=info.reason;
  row.tape=info.tape;
  row.work=info.work;
  row.parent=L.compile(structuredClone(spec)).feedback(structuredClone(start)).info().reason;
  assert.equal(row.parent,"tape limit");
  assert.equal(info.accepted,positive,info.reason);
  let imported;
  if(positive){
    assert.equal(info.local[0].type,"Coordinates");
    const proof=law.proof(),record=proof.receivers[0];
    assert.equal(record.type,"Coordinates");
    row.terms=record.terms.length;
    row.spaces=record.spaces.length;
    row.claim=hash(proof);
    row.widths=info.local[0].widths??null;
    assert.deepEqual(row.widths,record.basis?.map(b=>b.O.length)??null);
    for(const block of record.basis??[]){
      const ids=c.groups[place[block.digits[0]]];
      const zero=c.decode(Array(node.width).fill(0));
      for(const [j,r] of block.O.entries()){
        const v=sub(c.decode(block.B.map(b=>b[j])),zero);
        assert(v.every((x,i)=>!x||ids.includes(i)));
        for(let i=0;i<node.width;i++)if(!ids.includes(i))assert.equal(dot(r,c.P.map(row=>row[i])),0);
      }
    }
    const checked=checkSpaces(c,record);
    row.modules=checked.checks;
    row.members=checked.total;
    const damaged=structuredClone(record);
    const pivot=damaged.spaces.find(s=>place[s.digit]!==c.driver).diag;
    pivot[0]=pivot[0]===1?2:1;
    assert.throws(()=>checkSpaces(c,damaged),/wrong module size/);
    row.moduleMutants++;
    imported=p.verifyFeedback(start,structuredClone(proof));
    assert(imported.info().accepted);
    assert.deepEqual(imported.proof(),proof);
    const faults=[
      r=>r.spaces[0].Q[0][0]^=1,
      r=>r.spaces[0].diag[0]^=1,
      r=>r.terms[0].factor++,
      r=>r.terms.find(t=>t.ids.length).ids.pop()
    ];
    if(record.basis)faults.push(r=>r.basis[0].O[0][0]^=1);
    for(const mutate of faults){
      const falsehood=structuredClone(proof);
      mutate(falsehood.receivers[0]);
      assert.notDeepEqual(falsehood,proof);
      assert.throws(()=>p.verifyFeedback(start,falsehood),/receiver proof mismatch/);
      row.mutations++;
    }
    const changed=structuredClone(spec);
    changed.nodes[0].rows[part.q].matrix[0][node.width]^=1;
    const altered=A.compile(changed);
    assert.throws(()=>altered.verifyFeedback(start,proof),/receiver proof mismatch/);
    row.mutations++;
    const refused=p.feedback(start,{tape:1});
    assert.equal(refused.info().accepted,false);
    assert.equal(refused.proof(),null);
    const answer=refused.advance(start,37n);
    assert.deepEqual({state:answer.state,hit:answer.hit},literal(spec,start,37n));
    row.comparisons++;
  }else assert.equal(law.proof(),null);
  function compare(label,s,t,w,expected,methods,deep=false){
    log([label,s,t,w,expected]);
    row.queries++;
    for(const [name,f] of Object.entries(methods)){
      row.stage=label+"/"+name;
      const original=structuredClone(s),result=f(original,t,w);
      assert.deepEqual(original,s);
      if(deep)assert.equal(result.work.route,"feedback");
      assert.deepEqual({state:result.state,hit:result.hit},expected);
      row.comparisons++;
    }
    return expected.state;
  }
  function small(label,s,t,w){
    const reference=literal(spec,s,t,w);
    if(positive&&!w){
      assert.deepEqual(project(s,t),reference);
      row.cross++;
    }
    const all={native:p.native,automatic:p.advance,law:law.advance};
    if(imported)all.imported=imported.advance;
    return compare(label,s,t,w,reference,all);
  }
  const when=arrival(1),tie=arrival(c.tie);
  small("empty",start,0n);
  small("before-watch",start,when-1n,watch);
  const hit=small("on-watch",start,when,watch);
  assert.deepEqual(small("after-watch",start,when+1n,watch),hit);
  const before=small("before-tie",start,tie-1n),on=small("on-tie",start,tie);
  assert.deepEqual(small("resume",before,1n),on);
  small("after-tie",start,tie+1n);
  const sample=arrival(Math.min(233,Math.max(...c.moduli)+13));
  small("bounded",start,sample);
  const shifted=structuredClone(start);
  shifted.parts[0].pulses++;
  assert(!law.matches(shifted));
  small("phase",shifted,sample);
  const edited=structuredClone(on);
  edited.parts[0].x[place.indexOf(0)]^=1;
  small("intervene",edited,sample);
  const alt=structuredClone(start),d=place.indexOf(1),a=place.indexOf(0);
  alt.parts[0].x[d]=(part.x[d]+1)%16;
  const step=BigInt(node.rows[part.q].delay-part.age);
  const base=small("initial-row",start,step);
  const changed=small("perturb",alt,step);
  const difference=(changed.parts[0].x[a]-base.parts[0].x[a])&15;
  assert.equal(difference,latent[part.q][0][1]);
  assert.equal(difference===0,positive);
  if(kind==="tied"){
    const reversed=structuredClone(spec);
    reversed.wires.reverse();
    const endpoint=literal(reversed,start,tie);
    assert.notEqual(endpoint.state.parts[0].x[a],on.parts[0].x[a]);
    const reverse=A.compile(reversed).feedback(start);
    assert(reverse.info().accepted);
    compare("wire-order",start,tie,undefined,endpoint,{reverse:reverse.advance},true);
    row.order++;
  }
  if(positive){
    const methods={law:law.advance,imported:imported.advance};
    const y=project(start,wide);
    compare("giant",start,wide,undefined,y,methods,true);
    row.giant++;
    compare("long-watch",start,wide,watch,{state:hit,hit:{...watch,lanes:[],t:hit.t}},methods,true);
    const high=structuredClone(start);
    high.t+=1n<<718n;
    high.parts[0].x=part.x.map((v,j)=>v^(4*(1+j%3)));
    assert(law.matches(high));
    compare("high",high,wide+17n,undefined,project(high,wide+17n),methods,true);
    row.giant++;
    const resumed=p.feedback(before);
    assert(resumed.info().accepted);
    const remainder=wide-tie+1n;
    assert.deepEqual(project(before,remainder),y);
    row.cross++;
    compare("long-resume",before,remainder,undefined,y,{resumed:resumed.advance},true);
    row.giant++;
    const after=p.feedback(edited);
    assert(after.info().accepted);
    compare("long-intervention",edited,wide,undefined,project(edited,wide),{edited:after.advance},true);
    row.giant++;
    const cut=arrival(Math.max(...spec.wires.filter(w=>w.action.digit===a).map(w=>w.every))+c.tie);
    for(const j of [-1n,0n,1n]){
      const t=cut+j,expected=project(start,t);
      compare("lap"+j,start,t,undefined,expected,methods,true);
    }
    const end=(1n<<4096n)-start.t-1n;
    compare("last",start,end,undefined,project(start,end),methods,true);
    row.giant++;
    assert.throws(()=>law.advance(start,end+1n),/time overflow/);
  }
  assert.equal(hash(c),row.input);
  row.digest=digest.digest("hex");
  delete row.stage;
}
function campaign(seed){
  const A=require("../web/axis.js");
  const rows=list(kinds.length*8,index=>{
    const row={index,queries:0,comparisons:0,giant:0,mutations:0,cross:0,order:0,modules:0,members:0,moduleMutants:0,stage:"generate"};
    try{
      const c=hidden(seed,index);
      Object.assign(row,{kind:c.kind,input:hash(c),width:c.place.length,periods:c.moduli,stage:"compile"});
      exercise(A,c,row);
    }catch(e){row.failure=String(e.stack).slice(0,650)}
    return row;
  });
  const total=k=>rows.reduce((a,b)=>a+b[k],0);
  const failed=rows.filter(r=>r.failure).length;
  const count=rows.filter(r=>r.accepted).length;
  console.log(json({seed,graphs:rows.length,accepted:count,failed,queries:total("queries"),comparisons:total("comparisons"),
    giant:total("giant"),mutations:total("mutations"),cross:total("cross"),order:total("order"),
    modules:total("modules"),members:total("members"),moduleMutants:total("moduleMutants"),
    reductions:rows.filter(r=>r.widths).length,parentTapeRefusals:rows.filter(r=>r.parent==="tape limit").length,rows}));
  if(failed)process.exitCode=1;
}
if(require.main===module){
  if(process.argv.length!==3||!process.argv[2])throw Error("Usage: node lab/campaign.js SEED");
  campaign(process.argv[2]);
}
module.exports={hidden,literal,projector,clock};
