"use strict";
const {ensure}=require("../../mosaic/web/schema.js");
class Refusal extends Error{}
function charge(b,key,n){
  b[key]-=n;
  if(b[key]<0)throw new Refusal(key+" limit");
}
function islands({nodes,wires}){
  const groups=[],edges=nodes.map(()=>[]),seen=new Set();
  for(const [i,w] of wires.entries()){
    edges[w.from].push(i);
    edges[w.to].push(i);
  }
  for(let i=0;i<nodes.length;i++)if(!seen.has(i)){
    const nodeset=new Set([i]),ids=new Set();
    for(const u of nodeset){
      seen.add(u);
      for(const j of edges[u]){
        nodeset.add(wires[j].from);nodeset.add(wires[j].to);ids.add(j);
      }
    }
    const sorted=s=>Array.from(s).sort((a,b)=>a-b);
    groups.push({ids:sorted(nodeset),ports:sorted(ids)});
  }
  return groups;
}
function discover({nodes,wires},s,{ids,ports},budget){
  const units=ids.map(i=>nodes[i]),index=new Map(ids.map((i,k)=>[i,k]));
  const edges=ports.map(i=>wires[i]);
  const links=edges.map(w=>[index.get(w.from),index.get(w.to)]);
  const q=ids.map(i=>s.parts[i].q),due=ids.map((i,j)=>units[j].rows[q[j]].delay-s.parts[i].age);
  const phase=edges.map(w=>Number(s.parts[w.from].pulses%BigInt(w.every)));
  const seen=new Map(),trace=[];
  let t=0;
  for(;;){
    const key=q.join(",")+"/"+due.map(v=>v-t).join(",")+"/"+phase.join(",");
    if(seen.has(key))return {lead:seen.get(key),end:t,trace};
    charge(budget,"steps",1);
    charge(budget,"space",2*ids.length+ports.length);
    seen.set(key,t);
    t=Math.min(...due);
    const rows=[],sent=[],pulsed=new Set();
    for(let j=0;j<units.length;j++)if(due[j]===t){
      const row=units[j].rows[q[j]];
      rows.push(ids[j]);
      if(row.emit)pulsed.add(j);
      q[j]=row.next;
      due[j]=t+units[j].rows[q[j]].delay;
    }
    for(let j=0;j<edges.length;j++){
      const [from,to]=links[j];
      if(!pulsed.has(from))continue;
      const w=edges[j];
      phase[j]=(phase[j]+1)%w.every;
      if((phase[j]+w.phase)%w.every)continue;
      sent.push(ports[j]);
      if(w.action.op==="goto"){
        q[to]=w.action.value;
        due[to]=t+units[to].rows[q[to]].delay;
      }
    }
    trace.push({t,rows,sent});
  }
}
function check({nodes,wires},s,{ids,ports},{lead,end,trace}){
  const tracks=new Map(ids.map(i=>{
    const {q,age}=s.parts[i];
    return [i,{q,age,rounds:0,pulses:0,changes:[{t:0,q,base:-age,rounds:0,pulses:0,pos:0}],ops:[],first:null}];
  }));
  const stamp=()=>[
    ...ids.flatMap(i=>[tracks.get(i).q,tracks.get(i).age]),
    ...ports.map(j=>tracks.get(wires[j].from).pulses%wires[j].every)
  ].join(",");
  let start=lead?null:stamp(),t=0;
  for(const e of trace){
    const dt=e.t-t;
    ensure(dt>0&&Number.isSafeInteger(e.t),"event time");
    t=e.t;
    const fired=new Set();
    let a=0,b=0;
    for(const i of ids){
      const u=tracks.get(i),r=nodes[i].rows[u.q];
      u.age+=dt;
      ensure(u.age<=r.delay,"lost boundary");
      if(u.age===r.delay){
        ensure(e.rows[a++]===i,"autonomous order");
        u.ops.push(r);u.rounds++;u.age=0;u.q=r.next;
        if(r.emit){fired.add(i);u.pulses++;u.first??=t}
      }
    }
    ensure(a&&a===e.rows.length,"extraneous row");
    for(const j of ports){
      const w=wires[j];
      if(!fired.has(w.from))continue;
      const initial=s.parts[w.from].pulses;
      if((initial+BigInt(tracks.get(w.from).pulses+w.phase))%BigInt(w.every))continue;
      ensure(e.sent[b++]===j,"wire order");
      const u=tracks.get(w.to),act=w.action;
      if(act.op==="goto"){u.q=act.value;u.age=0}
      else u.ops.push(act);
    }
    ensure(b===e.sent.length,"extraneous wire");
    for(const u of tracks.values()){
      const f=u.changes.at(-1);
      if(!u.age||f.pos!==u.ops.length)u.changes.push({t,q:u.q,base:t-u.age,rounds:u.rounds,pulses:u.pulses,pos:u.ops.length});
    }
    if(t===lead)start=stamp();
  }
  ensure(lead>=0&&end===t&&lead<end&&start===stamp(),"control did not return");
  return tracks;
}
function frame(list,t){
  let l=0,h=list.length;
  while(l+1<h){
    const mid=(l+h)>>>1;
    if(list[mid].t<=t)l=mid;
    else h=mid;
  }
  return list[l];
}
module.exports={charge,Refusal,islands,discover,check,frame};
