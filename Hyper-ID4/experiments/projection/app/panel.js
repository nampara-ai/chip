const engines=document.querySelectorAll("[data-plan]");
for(const b of engines)b.onclick=()=>{
 if(b.dataset.plan===sim.policy)return;
 pause();
 state=sim.select(b.dataset.plan);
 render();
 animate([]);
};
function resetComparison(){
 $("comparison").textContent="";
 $("comparison").hidden=true;
 $("readout").hidden=true;
}
function fieldNames(p,i){
 const labels=[];
 for(const id of p.key)if(Math.floor(id/21)===i){
  const n=id%21;
  labels.push(n<4?"R"+n:n===4?"Flags":"RAM["+(n-5)+"]");
 }
 return labels.length===2?labels.join(" and "):labels.join(", ")||"no live digits";
}
function explainKey(p){
 const fields=state.stations.map((_,i)=>fieldNames(p,i));
 const same=fields.every(k=>k===fields[0]);
 const key=same?"All stations use "+fields[0]:names[selected]+" uses "+fields[selected];
 const bytes=p.pcStrides[selected];
 const stride=p.pcStrides.every(n=>n===bytes)?"Each PC":names[selected]+"’s PC";
 $("explain").textContent=key+" for repeat checks. "+stride+" advances "+bytes+(bytes===1?" byte":" bytes")+" per step.";
}
function renderPlan(work){
 resetComparison();
 for(const b of engines)b.setAttribute("aria-pressed",String(b.dataset.plan===sim.policy));
 const p=work.projection,all=state.stations.length*92;
 $("reduction").hidden=!p;
 if(p){
  const count=number(p.liveBits),fixed=number(p.constantBits);
  $("key").textContent=count+" of "+number(all)+" bits";
  $("retained").style.width=100*p.liveBits/all+"%";
  $("fixed").style.width=100*p.constantBits/all+"%";
  $("scratch").style.width=100*p.scratchBits/all+"%";
  $("retainedCount").textContent=count+" live";
  $("fixedCount").textContent=fixed+" fixed";
  $("scratchCount").textContent=number(p.scratchBits)+" scratch";
  $("pcCount").textContent=number(8*p.pcStrides.length)+" PC";
  $("parameters").replaceChildren();
  metric("parameters","Step length",number(p.clocks)+(p.clocks===1?" clock":" clocks"));
  metric("parameters","History",number(p.history)+(p.history===1?" step":" steps"));
 }else{
  $("explain").textContent=sim.policy==="legacy"?"Original Dispatch selects dense or sparse execution. Choose Auto to enable state projection.":
    state.visibility!=="quiet"?"Host events request exact stops. Turn them off to explore long quiet intervals.":
    work.reason==="charge prior work"?"Auto is sampling shorter runs before compiling. Try +100,000 beats for a longer interval.":
    "Try +100,000 beats to see how the compiler checks for repeated states.";
 }
}
$("offset").oninput=resetComparison;
$("diagnostics").ontoggle=()=>{if($("diagnostics").open)pause()};
$("probe").onsubmit=e=>{
 e.preventDefault();pause();
 const el=$("comparison");
 el.hidden=false;
 $("readout").hidden=true;
 try{
  const q=sim.probe($("offset").valueAsNumber);
  const stop=q.signals?"public stop":q.clocks?"deadline":"current beat";
  const hex=(n,k)=>n.toString(16).padStart(k,"0").toUpperCase();
  const table=$("registers");
  table.replaceChildren();
  for(const [i,s] of q.states.entries()){
   const row=table.insertRow();
   const station=document.createElement("th");
   station.scope="row";station.textContent=names[i];row.append(station);
   for(const value of [hex(s.pc,2),hex(s.regs,4),hex(s.flags,1),s.ram.map(x=>hex(x,1)).join("")])
    row.insertCell().textContent=value;
  }
  $("readout").hidden=false;
  el.classList.remove("failed");
  const plural=(n,label)=>number(n)+" "+label+(n===1?"":"s");
  el.textContent="Match at +"+plural(q.clocks,"clock")+" ("+stop+"). "+
     modeNames[q.mode]+" and lockstep agree on all "+q.states.length+" processors, "+
     plural(q.transfers,"transfer")+" and "+plural(q.signals,"host signal")+".";
 }catch(error){
  el.classList.add("failed");
  el.textContent="Check failed. "+error.message;
 }
};
