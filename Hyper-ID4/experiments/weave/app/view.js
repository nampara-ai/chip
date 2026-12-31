"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const text=(id,v)=>$(id).textContent=v;
  const fmt=n=>n.toLocaleString("en-US");
  const signed=n=>n>0?"+"+n:String(n);
  const pct=x=>(100*x).toFixed(1)+"%";
  const ms=x=>x.toFixed(2)+" ms";
  const path=(id,d)=>$(id).setAttribute("d",d);
  const history=96;
  let p,live=false,cursor=0,replaying=false,failed=false;
  function fields(id,entries){
    const box=$(id);
    if(!box.children.length){
      for(const [key] of entries){
        const wrap=document.createElement("div");
        const label=document.createElement("span");
        label.textContent=key;
        wrap.append(label,document.createElement("b"));
        box.append(wrap);
      }
    }
    for(let i=0;i<entries.length;i++)box.children[i].lastChild.textContent=entries[i][1];
  }
  function status(){
    const n=p?.tape.length||0;
    const blocked=failed||replaying||n>=Scope.capacity;
    for(const id of ["run","step","pulse","drive","turns","wave"])$(id).disabled=blocked;
    $("reset").disabled=replaying;
    $("replay").disabled=!n||failed||replaying;
    $("spot").disabled=replaying||failed||!n;
    text("run",live?"Pause":"Run");
    text("status",failed?"Stopped":replaying?"Replaying":live?"Live":n>=Scope.capacity?"Full":"Paused");
    $("status").classList.toggle("live",live);
    text("verified",failed?"Check failed":n?"✓ Scalar match":"Ready");
    text("amplitude",signed(+$("drive").value));
    text("length",$("turns").value);
    text("record",fmt(n)+" / "+fmt(Scope.capacity)+" samples");
  }
  function halt(e){
    failed=true;live=false;replaying=false;
    status();
    text("error",e.message);
    $("error").hidden=false;
  }
  function trace(){
    const end=p.tape.length,first=Math.max(end-history,0),v=p.tape.slice(first,end),left=8*(history-v.length);
    let bars="";
    for(const [i,r] of v.entries()){
      const h=42*r.reused/r.elapsed;
      if(h)bars+="M"+(left+i*8+1)+" 278v-"+h+"h6v"+h+"Z";
    }
    function stairs(y){
      let d="";
      for(const [i,r] of v.entries())d+=(i?"V":"M"+left+" ")+y(r)+"h8";
      return d;
    }
    const phase=stairs(r=>120-r.ram[1]*7.2);
    path("output",phase);
    path("fill",phase?phase+"V129H"+left+"Z":"");
    path("drivepath",stairs(r=>180-2.5*r.event.applied));
    path("reusepath",bars);
    $("spot").min=first+1;
    $("spot").max=Math.max(1,end);
    text("from",v.length?fmt(first+1):"");
    text("to",end?fmt(end):"");
    inspect(end);
  }
  function inspect(index){
    cursor=index;
    const r=p.tape[index-1];
    if(r)$("spot").value=index;
    text("index",r?fmt(index):"0");
    const bars=r?["M",768-8*(p.tape.length-index)-4,"0V288"].join(" "):"";
    path("marker",bars);
    text("phase",r?r.ram[1]:"·");
    text("value",r?signed(r.event.applied):"·");
    text("portion",r?pct(r.reused/r.elapsed):"·");
    const tags={build:"Built",inside:"Interior",edge:"Boundary",local:"Local"};
    fields("details",[["RAM 0 input",r?r.old+" → "+r.driven:"·"],["Pulses",r?r.pulses:"·"],["Clocks",r?fmt(r.elapsed):"·"],
      ["Shared",r?fmt(r.reused):"·"],["Route",r?tags[r.tag]:"·"]]);
  }
  function paint(){
    status();trace();
    const t=p.totals,last=p.tape.at(-1);
    const part=t.clocks?t.reused/t.clocks:0;
    fields("totals",[["Guest clocks",fmt(t.clocks)],["Pulses",fmt(t.pulses)],["Reused clocks",fmt(t.reused)],["Share of clocks",pct(part)]]);
    $("level").style.width=pct(part);
    text("summary",fmt(t.shared)+" samples followed an existing path. "+fmt(t.interior)+" of "+fmt(t.joined)+" new links began inside a stored interval. "+fmt(t.restored)+" earlier inputs restored.");
    fields("timing",[["Plan creation",ms(t.setup)],["Apply inputs",ms(t.host)],["Engine calls",ms(t.engine)],["Scalar checks",ms(t.oracle)],
      ["First call",ms(t.first)],["Roots",fmt(last?.roots||0)+" / "+Scope.roots],["Slots",fmt(last?.retained||0)+" / "+Scope.slots],
      ["Intervals built",fmt(t.built)],["Evictions",fmt(t.evicted)],["Last link depth",fmt(last?.links||0)]]);
  }
  function sample(pulse=false){
    if(failed||replaying)return;
    text("replayStatus","");
    try{
      p.step({mode:$("wave").value,drive:+$("drive").value,turns:+$("turns").value,pulse});
      if(p.tape.length>=Scope.capacity)live=false;
      paint();
    }catch(e){halt(e)}
  }
  function pause(){live=false;status()}
  function start(warm){
    live=false;failed=false;replaying=false;
    $("error").hidden=true;
    text("replayStatus","");
    try{
      p=Scope.create();
      if(warm){
        for(let i=0;i<history;i++)p.step({mode:$("wave").value,drive:+$("drive").value,turns:+$("turns").value,pulse:false});
        live=!matchMedia("(prefers-reduced-motion: reduce)").matches;
      }
      paint();
    }catch(e){halt(e)}
  }
  async function replay(){
    live=false;replaying=true;status();
    try{
      const count=p.tape.length,next=Scope.create();
      for(let i=0;i<count;i++){
        if(!(i%32)){
          text("replayStatus","Replaying "+fmt(i)+" of "+fmt(count));
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        const original=p.tape[i],actual=next.step(original.event);
        Scope.verify(actual,original);
      }
      p=next;replaying=false;paint();
      text("replayStatus","Replay verified · "+fmt(count)+" samples");
    }catch(e){halt(e)}
  }
  $("run").onclick=()=>{live=!live;if(live)inspect(p.tape.length);status()};
  $("step").onclick=()=>{pause();sample()};
  $("pulse").onclick=()=>sample(true);
  $("reset").onclick=()=>start(false);
  $("replay").onclick=replay;
  $("drive").oninput=status;
  $("turns").oninput=status;
  $("spot").oninput=()=>{pause();inspect(+$("spot").value)};
  $("traces").onclick=e=>{
    if(replaying||failed||!p?.tape.length)return;
    const z=$("traces").getBoundingClientRect(),x=Math.max(0,Math.min(history-1,Math.floor((e.clientX-z.left)*history/z.width)));
    const i=p.tape.length-history+x+1;
    if(i>0){pause();inspect(i)}
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  start(true);
  setInterval(()=>{if(live)sample()},1000/15);
})();
