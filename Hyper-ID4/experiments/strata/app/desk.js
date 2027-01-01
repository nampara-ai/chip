"use strict";
const $=id=>document.getElementById(id);
const fmt=n=>BigInt(n).toLocaleString("en-US");
const sessions=new Map();
const plural=(n,word)=>fmt(n)+" "+word+(BigInt(n)===1n?"":"s");
const sum=a=>a.reduce((s,v)=>s+BigInt(v),0n);
const branchName=i=>i?"Fork "+i:"Original";
let id,scene,view,busy=false,selected=2,timer;
function el(tag,text,cls){
  const item=document.createElement(tag);
  if(text!=null)item.textContent=text;
  if(cls)item.className=cls;
  return item;
}
function button(label,fn,style){
  const b=el("button",label,style);
  b.type="button";
  b.onclick=fn;
  return b;
}
function row(...items){
  const r=el("div",null,"row");
  r.append(...items);
  return r;
}
function pair(label,value){
  const span=el("span",null,"stat");
  span.append(el("span",label),el("b",value));
  return span;
}
function gauge(value,max,label){
  const p=el("progress",null,value===max?"full":"");
  p.value=value;
  p.max=max;
  p.setAttribute("aria-label",label);
  return p;
}
function pause(){
  clearInterval(timer);
  timer=null;
  $("play").textContent="Play";
}
function activate(){
  $("title").textContent=scene.title;
  $("description").textContent=scene.description;
  const cascade=view.name==="cascade";
  $("done").textContent=cascade?"Output pulses":view.name==="factory"?"Dispatched":"Served";
  $("waiting").textContent=cascade?"Armed":"Waiting";
  $("rejected").textContent=cascade?"Source pulses":"Rejected";
  $("wireNote").hidden=cascade;
  $("lookahead").textContent=cascade?"Search up to a quintillion ticks":"Search ahead up to 4,096 ticks";
  $("long").textContent=cascade?"+10¹⁸":"+1M";
  $("long").title="Advance "+fmt(view.limit)+" ticks";
  $("ticks").title="Enter 1 to "+fmt(view.limit)+" ticks";
  for(const name of ["factory","grid","cascade"])$(name).setAttribute("aria-pressed",String(view.name===name));
  $("console").hidden=false;
  events();
}
function openScene(name){
  pause();
  if(busy||view?.name===name)return;
  if(view)sessions.set(view.name,{id,view,scene,selected,event:$("event").value,ticks:$("ticks").value});
  const saved=sessions.get(name);
  if(!saved)return send({op:"open",name});
  ({id,view,scene,selected}=saved);
  $("error").textContent="";
  activate();
  $("event").value=saved.event;
  $("ticks").value=saved.ticks;
  render();
}
async function send(cmd,play=false){
  if(!play)pause();
  if(busy)return;
  busy=true;
  $("console").setAttribute("aria-busy","true");
  $("error").textContent="";
  try{
    const r=await fetch("/api",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({id,revision:view?.revision,...cmd})});
    const result=await r.json();
    if(!r.ok)throw Error(result.error);
    view=result;
    if(cmd.op==="open"){
      id=view.id;
      scene=view.scene;
      selected=view.name==="cascade"?scene.spec.nodes.length-1:2;
      $("ticks").value="120";
      activate();
    }
    render();
  }catch(e){
    pause();
    $("error").textContent=e.message;
  }finally{
    busy=false;
    $("console").setAttribute("aria-busy","false");
  }
}
function events(){
  const cell=scene.spec.nodes[selected].kind==="cell";
  const choices=cell?[["blocked","Rejected"],["full","Buffer fills"],["shipped","Service"]]:[["pulse","Pulse"]];
  $("event").replaceChildren(...choices.map(([key,label])=>new Option(label,key)));
}
function card(node,i){
  const p=view.state.parts[i],d=scene.details[i],cell=node.kind==="cell";
  const b=button("",()=>{
    pause();
    selected=i;
    events();
    render();
    if(innerWidth<841)$("inspector").scrollIntoView({block:"nearest"});
  },"station");
  b.setAttribute("aria-pressed",String(selected===i));
  const heading=el("span",scene.labels[i],"cardtop");
  const badge=cell?p.packing?"Online":"Failed":d.phases[p.q];
  heading.append(el("span",badge,"badge"+(cell&&!p.packing||!cell&&badge==="Shed"?" fault":"")));
  b.append(heading);
  if(cell){
    p.q.forEach((q,j)=>{
      const k=node.config.lanes[j].capacity;
      b.append(pair(d.lanes[j]+(p.enabled[j]?"":" · held"),q+" / "+k),gauge(q,k,d.lanes[j]));
    });
    b.append(el("small",fmt(sum(p.shipped))+" served · "+fmt(sum(p.blocked))+" rejected"));
  }else{
    const max=node.rows[p.q].delay;
    b.append(pair("Phase age",p.age+" / "+max),gauge(p.age,max,"Phase age"),
      pair("Digits",p.x.join(" · ")),el("small",plural(p.pulses,"pulse")+" · "+plural(p.rounds,"transition")));
  }
  return b;
}
function inspect(){
  const target=selected,n=scene.spec.nodes[target],p=view.state.parts[target],d=scene.details[target];
  $("station").textContent=scene.labels[target];
  $("explain").textContent=d.note;
  const tools=$("tools");
  tools.replaceChildren();
  const edit=action=>()=>send({op:"edit",target,action});
  if(n.kind==="cell"){
    tools.append(row(el("span","Service every "+n.config.period+" ticks"),
      button(p.packing?"Fail":"Repair",edit({op:"pack",value:!p.packing}),p.packing?"danger":"primary")));
    d.lanes.forEach((name,lane)=>{
      const enabled=p.enabled[lane];
      tools.append(row(el("span",name+" · "+n.config.lanes[lane].period+" ticks"),
        button(enabled?"Hold":"Open",edit({op:"feed",lane,value:!enabled})),
        button("Add 1",edit({op:"deliver",lane}))));
    });
    tools.append(el("small","Idle "+fmt(p.idle)+" · Next lane "+d.lanes[p.turn]+" · Bus "+p.bus));
  }else{
    tools.append(row(...d.phases.map((name,value)=>button("Start "+name,edit({op:"goto",value})))));
    d.digits.forEach((name,i)=>tools.append(pair(name,p.x[i])));
    tools.append(el("small","Each digit wraps after 15. Starting a phase resets its age."));
  }
}
function tableRow(values){
  const tr=el("tr");
  for(const x of values){
    const td=el("td");
    td.append(x);
    tr.append(td);
  }
  return tr;
}
function connection(w,i){
  const a=w.action,d=scene.details[w.to];
  const label=a.op==="deliver"?"Add 1 to "+d.lanes[a.lane]:
    a.op==="feed"?(a.value?"Open ":"Hold ")+d.lanes[a.lane]:
    a.op==="goto"?"Start "+d.phases[a.value]:"Add "+a.value+" to "+d.digits[a.digit];
  return tableRow([scene.labels[w.from],w.every?"Every "+w.every+" pulses":w.event,scene.labels[w.to],label,fmt(view.state.counts[i])]);
}
function render(){
  const {state,active,hit,label,watch,dt,checked}=view;
  $("line").textContent=branchName(active)+" / Tick";
  $("tick").textContent=fmt(state.t);
  $("undo").disabled=!view.undo;
  $("fork").disabled=view.lines.length===8;
  const w=view.work;
  $("check").disabled=!w?.replay||checked;
  $("route").textContent=w?({native:"Native",orbit:"Recurrence",hierarchy:"Hierarchy",mosaic:"Mosaic"})[w.route]:"Ready";
  $("elapsed").textContent=w?fmt(w.elapsed):"·";
  const folded=w?.route==="hierarchy";
  $("workLabel").textContent=folded?"Min. periodic ticks":"Calendar cuts";
  $("workLabel").title=folded?"Smallest tick count represented by complete periods across stations":"Event boundaries processed in the selected route";
  $("work").textContent=w?fmt(folded?w.skipped:w.cuts):"·";
  const cascade=view.name==="cascade";
  $("chargeLabel").textContent=cascade?"Total output pulses":"Guest clocks";
  $("charge").textContent=cascade?fmt(state.parts.at(-1).pulses):w?fmt(w.clocks):"·";
  const info=[label];
  if(hit){
    info[0]=scene.labels[hit.node]+" "+hit.event+" at tick "+fmt(hit.t);
    if(hit.lanes?.length)info.push(hit.lanes.map(i=>scene.details[hit.node].lanes[i]).join(", "));
  }else if(watch)info[0]="No "+watch.event+" in "+fmt(dt)+" ticks";
  if(checked)info.unshift("Direct replay matched");
  if(w?.route==="orbit")info.push(fmt(w.skipped)+" ticks skipped");
  if(w&&!cascade)info.push(plural(w.calls,"cell call"));
  if(w&&!w.replay)info.push("Direct replay limit is 4,096 ticks");
  if(!w)info.push("Advance or search to inspect the next interval");
  $("status").textContent=info.join(" · ");
  $("network").replaceChildren(...scene.spec.nodes.map(card));
  inspect();
  $("branches").replaceChildren(...view.lines.map((s,i)=>{
    const tr=tableRow([button(branchName(i),()=>send({op:"select",line:i})),fmt(s.t),fmt(s.completed),fmt(s.waiting),fmt(s.rejected)]);
    if(active===i)tr.className="active";
    return tr;
  }));
  $("wires").replaceChildren(...scene.spec.wires.map(connection));
  $("raw").textContent=JSON.stringify({state,hit,work:w,spec:scene.spec},null,2);
}
for(const name of ["grid","factory","cascade"])$(name).onclick=()=>openScene(name);
$("reset").onclick=()=>send({op:"open",name:view?.name??"factory"});
$("play").onclick=()=>{
  if(timer)return pause();
  $("play").textContent="Pause";
  timer=setInterval(()=>send({op:"advance",dt:4},true),350);
};
$("step").onclick=()=>send({op:"advance",dt:1});
$("jump").onsubmit=e=>{
  e.preventDefault();
  send({op:"advance",dt:$("ticks").value});
};
$("long").onclick=()=>send({op:"advance",dt:view.limit});
$("search").onsubmit=e=>{
  e.preventDefault();
  send({op:"advance",dt:view.name==="cascade"?view.limit:4096,watch:{node:selected,event:$("event").value}});
};
$("undo").onclick=()=>send({op:"undo"});
$("fork").onclick=()=>send({op:"fork"});
$("check").onclick=()=>send({op:"verify"});
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
send({op:"open",name:"factory"});
