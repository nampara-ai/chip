"use strict";
const assert=require("node:assert/strict");
const {sample,generator,raw}=require("../lab/discovery.js");
const {build,evolve,parse}=require("../web/language.js");
const {verify,discover,InvalidLaw}=require("../web/discovery.js");
const dense=require("../../dispatch/web/compiler.js");
const slots=Array.from({length:16},(_,i)=>i);
function index(law,ram){
  return law.controls.reduce((q,i,k)=>q+(ram[i]<<(4*k)),0);
}
function apply(law,ram){
  const row=law.rows[index(law,ram)];
  const payload=slots.filter(i=>!law.controls.includes(i));
  const x=payload.map(i=>ram[i]).concat(1),out=ram.slice();
  for(const [i,d] of payload.entries()){
    out[d]=row.matrix[i].reduce((v,c,j)=>v+c*x[j],0)%16;
  }
  for(const [i,d] of law.controls.entries())out[d]=(row.next>>(4*i))&15;
  return out;
}
function loop({a,b,c,kind},ram){
  const y=ram.slice();
  let cost=6;
  for(;;){
    y[a]=(y[a]-1)&15;
    if(!y[a])return {cost,ram:y};
    cost+=9;
    if(kind===3)y[b]&=c;
    if(kind===4)y[b]|=c;
    if(kind===5)y[b]^=c;
    if(kind===8)y[b]>>=1;
  }
}
function check(program,rand,stats,model){
  const {devices,wires,start,proof}=program;
  const law=discover(devices,wires,start);
  assert.ok(law);
  assert.deepEqual(law.controls,(model?model.controls:[program.a,program.b]).slice().sort((a,b)=>a-b));
  verify(devices,wires,law);
  const [{rom}]=devices,quiet=dense.compile([{rom,publish:1n,watches:[{pc:[255,start[0].pc]}]}],[],"dense");
  const watched=dense.compile(devices,wires,"dense");
  const measured=rand(256),costs=new Set();
  const engine=require("../web/foundry.js").compile(devices,wires,law);
  for(let q=0;q<256;q++){
    const ram=slots.map(()=>rand(16));
    ram[law.controls[0]]=q&15;ram[law.controls[1]]=q>>4;
    const s=[{...law.guard,ram}],row=law.rows[q];
    const expected=model?{ram:evolve(model,ram)}:loop(program,ram);
    if(!model)assert.equal(row.cost,expected.cost);
    costs.add(row.cost);
    assert.deepEqual(apply(law,ram),expected.ram);
    if(proof){
      assert.deepEqual(apply(proof,ram),expected.ram);
      const twin=proof.rows[index(proof,ram)];
      for(const k of ["cost","read","write","mask","first"])assert.equal(row[k],twin[k]);
    }
    const stop=quiet.run(s,256);
    assert.equal(stop.hits[0],1n);
    assert.equal(stop.elapsed,row.cost);
    assert.deepEqual(stop.states,[{...law.guard,ram:expected.ram}]);
    const hit=watched.run(s,row.cost);
    assert.equal(hit.elapsed,row.first||row.cost);
    assert.equal(String(hit.hits[0]),row.mask);
    if(hit.hits[0])stats.publishedRows++;
    const native=engine.measure(s,1);
    assert.equal(native.work.mode,"native-law");
    assert.equal(native.work.rounds,Number(hit.elapsed===row.cost));
    assert.equal(native.elapsed,hit.elapsed);
    assert.deepEqual(native.hits,hit.hits);
    assert.deepEqual(native.states,hit.states);
    stats.nativeReturns++;
    if(q===measured){
      let states=s,read=0,write=0;
      for(let t=0;t<row.cost;t++){
        const op=rom[states[0].pc];
        if(op>>4===11)read|=(1<<(op&15))&~write;
        if(op>>4===12)write|=1<<(op&15);
        states=quiet.run(states,1).states;
      }
      assert.equal(read,row.read);assert.equal(write,row.write);
      stats.maskTraces++;stats.referenceClocks+=row.cost;
    }
    stats.rows++;
    stats.referenceClocks+=stop.elapsed+hit.elapsed;
  }
  if(costs.size>1)stats.variable++;
  stats.maxCost=Math.max(stats.maxCost,...costs);
  const t=law.rows[index(law,start[0].ram)].cost;
  for(const n of [1,t-1,t,t+1,257+rand(20000)]){
    const expected=watched.run(start,n),r=engine.run(start,n);
    assert.equal(r.elapsed,expected.elapsed);
    assert.deepEqual(r.hits,expected.hits);
    assert.deepEqual(r.states,expected.states);
    stats.deadlines++;stats.referenceClocks+=expected.elapsed;
  }
}
function campaign(seed,n){
  const stats={seed:String(seed),source:n,raw:n,rows:0,publishedRows:0,variable:0,maxCost:0,
    deadlines:0,nativeReturns:0,referenceClocks:0,maskTraces:0};
  for(let i=0;i<n;i++){
    const {source,ram,observation}=sample(seed,i),program=build(source,observation);
    program.start[0].ram=ram;
    const rand=generator(String(seed)+"/check",i);
    check(program,rand,stats,parse(source));
    check(raw(seed,i),rand,stats);
  }
  return stats;
}
function arithmetic(){
  let checks=0;
  for(let kind=1;kind<=8;kind++){
    const entry=(252+kind)&255,rom=Array(256).fill(0);
    [179,164,186,kind*16+1,201,167,144,19,248].forEach((v,i)=>{rom[(entry+i)&255]=v});
    const after={pc:[255,(entry+4)&255]};
    const watches=slots.map(v=>({...after,regs:[15,v]}))
      .concat(slots.map(v=>({...after,flags:[15,v]})),slots.map(v=>({...after,regs:[240,v<<4]})),
        slots.map(v=>({...after,ram:[[10,15,v]]})));
    const devices=[{rom,watches,publish:(1n<<64n)-1n}];
    const start=[{pc:entry,flags:0,regs:0x1011,ram:slots.slice()}];
    const law=discover(devices,[],start),oracle=dense.compile(devices,[],"dense");
    const quiet=dense.compile([{rom,watches:[],publish:0n}],[],"dense");
    assert.deepEqual(law.controls,[3,10]);
    for(let q=0;q<256;q++){
      const s=structuredClone(start),ram=s[0].ram;
      ram[3]=q&15;ram[10]=q>>4;
      const h=oracle.run(s,9);
      assert.equal(h.elapsed,4);
      assert.equal(law.rows[q].first,h.elapsed);
      assert.equal(law.rows[q].mask,String(h.hits[0]));
      assert.equal(law.rows[q].cost,9);
      assert.deepEqual(quiet.run(s,9).states,[{...law.guard,ram:apply(law,ram)}]);
      checks++;
    }
  }
  return checks;
}
function negatives(){
  const {source,observation}=sample("mutation",3);
  const {devices,wires,proof}=build(source,observation);
  let rejected=0;
  for(const mutate of [
    p=>p.version++,p=>p.binding.rom[0]^=1,p=>p.binding.watches[0].ram[0][2]^=1,
    p=>p.binding.publish="0",p=>p.controls.reverse(),p=>p.controls[1]=p.controls[0],
    p=>p.rows.pop(),p=>p.guard.flags^=8,p=>p.guard.regs^=1,p=>p.guard.pc^=128,
    p=>p.rows[255].next^=16,p=>p.rows[253].cost++,p=>p.rows[219].read^=1,
    p=>p.rows[176].write^=1,p=>p.rows[111].first++,p=>p.rows[39].mask="-1",
    p=>p.rows[224].matrix[8][14]^=1,p=>p.rows[198].matrix[3][7]^=1
  ]){
    const p=structuredClone(proof);
    mutate(p);
    assert.throws(()=>verify(devices,wires,p),InvalidLaw);
    rejected++;
  }
  const changed=structuredClone(devices),p=structuredClone(proof);
  const pc=(source.entry+3)&255;
  changed[0].rom[pc]=49;
  p.binding.rom[pc]=49;
  assert.throws(()=>verify(changed,wires,p),InvalidLaw);
  rejected++;
  const {devices:d,start,a,b}=raw("third",0);
  const third=slots.find(i=>i!==a&&i!==b);
  d[0].watches=[{ram:[[third,1,0]]}];d[0].publish=1n;
  assert.equal(discover(d,[],start),null);
  rejected++;
  const bad=[["add",a,third],["shr",third],["xor",third,b],["below",third,3,["set",a,1]],
    ["unless",a,3,["wait",1]],["wait",129],["set",b,16],["unknown",b,0]];
  for(const item of bad){
    assert.throws(()=>build({controls:[a,b],body:[item]}));
    rejected++;
  }
  assert.throws(()=>build({controls:[a,b],body:[]},{watches:[{ram:[[third,1,0]]}],publish:1n}),InvalidLaw);
  rejected++;
  const s=[{pc:0,regs:17,flags:0,ram:slots.slice()}];
  assert.equal(discover([{rom:[241,240],watches:[],publish:0n}],[],s),null);
  assert.equal(discover([{rom:[0],watches:[],publish:0n}],[],s),null);
  rejected+=2;
  return rejected;
}
function edges(){
  const s=[{pc:0,regs:17,flags:0,ram:slots.slice()}];
  const wrap=Array(256).fill(0);
  wrap[255]=1;
  const law=discover([{rom:wrap,watches:[],publish:0n}],[],s);
  assert.equal(law.rows[0].cost,256);
  const p=build({controls:[13],entry:255,body:[["bias",13,1],["below",13,5,["add",12,5]]]});
  assert.deepEqual(discover(p.devices,[],p.start),p.proof);
  const inferred=build({controls:[13,2],body:[["bias",2,7],["below",2,8,["add",13,2]],["add",2,13]]});
  assert.deepEqual(discover(inferred.devices,[],inferred.start).controls,[2,13]);
  const q=build({controls:[7],body:[["shl",6],["add",2,6]]},{
    watches:[{op:[255,198],ram:[[6,1,0]],flags:[8,0]}],publish:1n});
  assert.equal(q.proof.rows[0].first,3);
  return 4;
}
if(require.main===module)console.log(JSON.stringify({arithmetic:arithmetic(),edges:edges(),rejected:negatives(),
  campaign:campaign("development",8)}));
module.exports={campaign,arithmetic,edges,negatives};
