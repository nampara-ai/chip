"use strict";
const assert=require("node:assert/strict");
const {once}=require("node:events");
const {compile}=require("../web/mosaic.js");
const {factory,grid}=require("../app/scenarios.js");
const {server,session}=require("../app/server.js");

function workload(build){
  for(const n of [0,-1,1.5,129])assert.throws(()=>build(n));
  const {spec,labels}=build(2);
  assert.equal(spec.nodes.length,8);
  assert.equal(new Set(labels).size,spec.nodes.length);
  const p=compile(spec);
  const start=p.initial(),untouched=structuredClone(start);
  const a=p.advance(start,600n),b=p.direct(start,600n);
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.hit,b.hit);
  const disabled=p.edit(start,2,{op:"pack",value:false});
  const c=p.advance(disabled,600n);
  assert.deepEqual(c.state.parts.slice(4),a.state.parts.slice(4));
  assert.notDeepEqual(c.state.parts[2],a.state.parts[2]);
  assert.deepEqual(start,untouched);
}

function exercise(name){
  const model=session(name);
  const run=(op,args={})=>model.run({revision:model.view().revision,op,...args});
  const first=run("advance",{dt:120}),original=structuredClone(first);
  assert(first.lines[0].completed>0n);
  assert(run("verify").checked);
  assert.equal(run("fork").active,1);
  const edit=action=>run("edit",{action,target:2});
  edit({op:"pack",value:false});
  edit({op:"feed",lane:0,value:false});
  const old=model.view().state.parts[2].q[0];
  const added=edit({op:"deliver",lane:0});
  assert.equal(added.state.parts[2].q[0],Math.min(old+1,model.scene.spec.nodes[2].config.lanes[0].capacity));
  run("undo");
  run("undo");
  const watch={node:2,event:"blocked"};
  const halted=run("advance",{dt:4096,watch});
  assert.equal(halted.hit.event,watch.event);
  assert.equal(halted.hit.t,halted.state.t);
  assert(halted.hit.lanes.length>0);
  assert.equal(halted.lines[1].completed,first.lines[0].completed);
  assert(halted.lines[1].rejected>first.lines[0].rejected);
  assert(run("verify").checked);
  const controller=name==="factory"?3:1;
  assert.equal(halted.state.parts[controller].q,1);
  edit({op:"pack",value:true});
  const restored=run("advance",{dt:120});
  assert(restored.lines[1].completed>halted.lines[1].completed);
  assert.deepEqual(run("select",{line:0}).state,original.state);
  const pulse=run("advance",{dt:512,watch:{node:3,event:"pulse"}});
  assert.equal(pulse.hit.event,"pulse");
  assert(run("verify").checked);
  const before=model.view();
  for(const x of [0,-1,4097,1.2,"2"])assert.throws(()=>run("advance",{dt:x}));
  assert.throws(()=>run("edit",{target:3,action:{op:"goto",value:99}}));
  assert.throws(()=>run("advance",{dt:1,watch:{node:2,event:"pulse"}}));
  assert.throws(()=>run("select",{line:5}));
  assert.throws(()=>model.run({op:"undo",revision:0}));
  assert.deepEqual(model.view(),before);
  for(let i=0;i<260;i++)run("edit",{target:3,action:{op:"goto",value:0}});
  for(let i=0;i<256;i++)run("undo");
  assert.throws(()=>run("undo"));
}

function examples(){
  for(const name of ["factory","grid"]){
    const model=session(name);
    const act=(op,args={})=>model.run({revision:model.view().revision,op,...args});
    const advance=(dt,watch)=>act("advance",{dt,watch});
    const pack=value=>act("edit",{target:2,action:{op:"pack",value}});
    if(name==="factory"){
      assert.equal(advance(120).lines[0].completed,8n);
      act("fork");
      pack(false);
    }
    const trip=advance(4096,{node:2,event:"blocked"});
    assert.deepEqual(trip.hit,{node:2,event:"blocked",lanes:[0],t:name==="factory"?172n:366n});
    assert(act("verify").checked);
    if(name==="factory"){
      assert.equal(trip.state.parts[1].enabled[1],false);
      assert.equal(trip.state.parts[3].q,1);
      pack(true);
      advance(120);
      act("select",{line:0});
      assert.deepEqual(advance(172).lines,[
        {t:292n,completed:21n,waiting:11,rejected:11n},
        {t:292n,completed:17n,waiting:13,rejected:12n}
      ]);
    }else{
      assert.equal(trip.state.parts[2].enabled[1],false);
      assert.equal(trip.state.parts[1].q,1);
      assert.equal(advance(4096,{node:1,event:"pulse"}).hit.t,532n);
    }
    assert(act("verify").checked);
  }
}

async function network(){
  const app=server();
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  try{
    const url="http://127.0.0.1:"+app.address().port;
    const post=(cmd,headers={})=>fetch(url+"/api",{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(cmd)});
    for(const file of ["/","/style.css","/desk.js"])assert.equal((await fetch(url+file)).status,200);
    assert.equal((await fetch(url+"/server.js")).status,404);
    const cmd={op:"open",name:"grid"};
    assert.equal((await post(cmd,{Origin:"https://example.org"})).status,403);
    assert.equal((await post(cmd,{"Content-Type":"text/plain"})).status,415);
    assert.equal((await post({op:"open",name:"bogus"})).status,400);
    const {id,revision,state}=await (await post(cmd)).json();
    assert.equal(state.t,"0");
    const step={id,revision,op:"advance",dt:128};
    const next=await (await post(step)).json();
    assert.equal(next.state.t,"128");
    assert.equal((await post(step)).status,400);
    const check=await (await post({op:"verify",id,revision:next.revision})).json();
    assert(check.checked);
  }finally{app.close()}
}

for(const build of [factory,grid])workload(build);
for(const name of ["factory","grid"])exercise(name);
examples();
network().then(()=>console.log("Mosaic applications, direct replay, branch isolation and HTTP passed"));
