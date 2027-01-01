"use strict";

(()=>{
  const $=id=>document.getElementById(id);
  const show=(id,text)=>$(id).textContent=String(text);
  const num=n=>n.toLocaleString("en-US");
  const sum=values=>values.reduce((x,y)=>x+y);
  const factory=FoundryFactory.create(FoundryFactory.demo(1)),config=factory.config[0];
  const inspect=inspector(factory),draw=drawPlant($("diagram"),config);
  const day=8640000n,start=2800n;
  const names=["Feed A","Feed B","Feed C","Shared packer"],letters=["A","B","C","P"];
  const colors=["#ffc475","#72c9ff","#ceafff","#77ebc5"];
  const events={full:"Buffer filled",blocked:"Parcel rejected",shipped:"Parcel shipped"};
  const branches=[{log:factory.history(),name:"Original",tip:start}];
  let active=0,playing=false,loop,last,carry=0,compared=0,checked=null;
  const branch=()=>branches[active];
  let state=factory.initial();

  function duration(t){
    const part=(n,p)=>String(n%p).padStart(2,"0");
    return (t>=day?num(t/day)+" d  ":"")+part(t/360000n,24n)+":"+part(t/6000n,60n)+":"+part(t/100n,60n)+"."+part(t,100n);
  }
  function compareBranches(){
    const rows=branches.map((b,i)=>{
      const s=(i===active?state:b.log.at(state.t)).cells[0];
      const values=[b.name,num(sum(s.shipped)),sum(s.q),num(sum(s.blocked))];
      return '<tr class="'+(i===active?"current":"")+'"><td>'+values.join("</td><td>")+"</td></tr>";
    });
    $("comparisons").innerHTML=rows.join("");
    compared=performance.now();
  }
  function record(){
    const entries=branch().log.entries();
    $("branch").replaceChildren(...branches.map((b,i)=>new Option(b.name,String(i),false,i===active)));
    show("editCount",entries.length+" edit"+(entries.length===1?"":"s"));
    $("edits").replaceChildren();
    if(!entries.length){
      const message=document.createElement("p");
      message.textContent="Hold a gate to record a change on this timeline.";
      $("edits").append(message);
    }
    for(const {t,edit} of entries.reverse()){
      const button=document.createElement("button");
      button.innerHTML="<span>"+num(t)+"</span>"+names[edit.lane??3]+" · "+(edit.enabled?"Opened":"Held");
      button.onclick=()=>seek(t);
      $("edits").append(button);
    }
  }
  function drawClock(){
    const {t}=state,tip=branch().tip,limit=tip||1n;
    const steps=limit<10000n?limit:10000n;
    show("time",num(t));
    show("clockLabel",duration(t));
    show("tip",num(tip));
    const scrub=$("scrub");
    scrub.max=String(steps);
    scrub.value=String((t*steps+limit/2n)/limit);
    scrub.style.setProperty("--position",Number(scrub.value)*100/Number(steps)+"%");
    scrub.setAttribute("aria-valuetext",num(t)+" ticks");
    scrub.disabled=!tip;
    $("marks").innerHTML=branch().log.entries().map(x=>
      '<span style="left:'+Number(x.t*10000n/limit)/100+'%" title="Gate edit at '+num(x.t)+'"></span>').join("");
    $("previous").disabled=t===0n;
  }
  function render(){
    const s=state.cells[0],sent=sum(s.shipped),rejected=sum(s.blocked),slots=sent+s.idle;
    draw(state);
    show("shipped",num(sent));
    show("blocked",num(rejected));
    show("buffer",sum(s.q)+" / "+sum(config.lanes.map(x=>x.capacity)));
    const ratio=slots?sent*1000n/slots:0n;
    show("util",slots?ratio/10n+"."+ratio%10n+"%":"N/A");
    $("blocked").classList.toggle("warn",rejected>0n);
    for(const k of ["blocked","shipped"])$(k).classList.toggle("compact",$(k).textContent.length>9);
    show("turn",letters[s.turn]);
    show("bus",s.bus.toString(2).padStart(4,"0"));
    drawClock();
    [...s.enabled,s.packing].forEach((on,i)=>{
      const lane=config.lanes[i];
      const period=lane?.period??config.period;
      show("period"+i,(lane?s.q[i]+"/"+lane.capacity+" · ":"")+period+" ticks");
      show("gate"+i,on?"Open":"Held");
      $("gate"+i).setAttribute("aria-checked",String(on));
    });
    if(!playing||performance.now()-compared>=150)compareBranches();
  }
  function play(on){
    playing=on;
    cancelAnimationFrame(loop);
    show("status",on?"Running":"Paused");
    $("statusLight").style.background=on?"#77ebc5":"#ffc475";
    $("play").innerHTML=on?'<svg viewBox="0 0 16 16"><path d="M2 1H6V15H2ZM10 1H14V15H10Z"/></svg>Pause':'<svg viewBox="0 0 16 16"><path d="M3 1L15 8 3 15Z"/></svg>Play';
    carry=0;
    last=performance.now();
    if(on)loop=requestAnimationFrame(frame);
    else compareBranches();
  }
  function frame(now){
    carry+=Math.max(0,now-last)*Number($("speed").value)/10;
    last=now;
    if(carry>=1){
      const ticks=Math.floor(carry);
      carry-=ticks;
      move(state.t+BigInt(ticks));
    }
    loop=requestAnimationFrame(frame);
  }
  function invalidate(){
    checked=null;
    $("runs").hidden=true;
    $("proof").className="";
    show("proof",state.t?"Check the latest interval against host and direct ID4 execution.":"Advance at least one factory tick to compare execution.");
    $("verify").disabled=!state.t;
  }
  function move(to){
    const b=branch();
    if(to>state.t&&state.t>=b.log.info().last){
      const r=factory.advance(state,to-state.t),w=r.work;
      show("receipt","+"+num(to-state.t)+" ticks  ·  "+num(w.lookups)+" lookups  ·  "+num(w.reusedCalls)+" cached calls  ·  "+num(w.repeatedCellTicks)+" repeated ticks  ·  "+num(w.clocks)+" logical ID4 clocks");
      state=r.state;
    }else{
      state=b.log.at(to);
      show("receipt","History restored at tick "+num(to));
    }
    if(to>b.tip)b.tip=to;
    invalidate();
    render();
  }
  function seek(t){
    play(false);
    move(t<0n?0n:t);
  }
  function fork(){
    play(false);
    const next={log:branch().log.fork(state.t),name:"Fork "+branches.length,tip:state.t};
    active=branches.push(next)-1;
    show("message",next.name+" shares the recorded history through tick "+num(state.t)+".");
    show("receipt","New timeline at tick "+num(state.t));
    record();
    invalidate();
    render();
  }
  function toggle(i){
    play(false);
    const auto=state.t<branch().tip;
    if(auto)fork();
    const x=state.cells[0],enabled=!(i===3?x.packing:x.enabled[i]);
    const edit={cell:0,enabled};
    if(i!==3)edit.lane=i;
    state=branch().log.edit(state.t,edit);
    show("message",(auto?branch().name+" created. ":"")+names[i]+(enabled?" opened":" held")+" at tick "+num(state.t)+".");
    show("receipt","Gate change recorded");
    record();
    invalidate();
    render();
  }
  function find(){
    play(false);
    const event=$("event").value,log=branch().log,end=state.t+day;
    const deadlines=new Set(log.entries().map(row=>row.t).filter(t=>t>state.t&&t<=end));
    deadlines.add(end);
    let s=state;
    for(const t of deadlines){
      const {hit}=factory.advance(s,t-s.t,{cell:0,event});
      if(hit){
        move(hit.t);
        show("message",events[hit.event]+" on "+hit.lanes.map(i=>letters[i]).join(", ")+" at tick "+num(hit.t)+". Step back one tick to intervene.");
        return;
      }
      if(t<end)s=log.at(t);
    }
    show("message","No matching event in the next simulated day. Clock unchanged.");
  }
  function verify(){
    play(false);
    invalidate();
    if(!state.t)return;
    try{
      const result=FoundryReplay.check(factory,branch().log,state,BigInt($("window").value));
      const {from,elapsed,edits,steps,calls,lookups,laneHits,reused,repeats,lastCall}=result;
      show("proof","Matched  ·  "+branch().name+"  ·  tick "+num(from)+" to "+num(state.t)+"  ·  "+edits+" gate edit"+(edits===1?"":"s"));
      $("proof").className="valid";
      show("scalar",num(elapsed));
      show("steps",num(steps));
      show("lookups",num(lookups));
      show("detail",num(calls)+" logical calls  ·  "+num(steps)+" logical ID4 clocks\n"+
        num(laneHits)+" lane hits cover "+num(reused)+" calls  ·  "+num(repeats)+" repeated ticks cover "+num(calls-lookups-reused)+" calls");
      show("lastCall",lastCall?lastCall.name+"  ·  factory tick "+num(lastCall.t):"No routine ran during this interval");
      $("trace").disabled=!lastCall;
      $("runs").hidden=false;
      checked=result;
    }catch(error){
      $("proof").className="failed";
      show("proof","Check failed. "+error.message);
    }
  }
  function open(){
    play(false);
    if(!checked&&state.t)verify();
    if(!state.t||checked)inspect(checked?.lastCall);
    else $("proof").scrollIntoView({block:"center"});
  }
  $("gates").innerHTML=names.map((name,i)=>
    '<div class="gate"><div class="gateName"><span style="color:'+colors[i]+'">'+letters[i]+'</span><div><b>'+name+'</b><small id="period'+i+'"></small></div></div><button role="switch" aria-label="'+name+'" id="gate'+i+'" aria-checked="true"></button></div>').join("");
  names.forEach((_,i)=>$("gate"+i).onclick=()=>toggle(i));
  $("play").onclick=()=>play(!playing);
  $("previous").onclick=()=>seek(state.t-1n);
  $("next").onclick=()=>seek(state.t+1n);
  document.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>seek(state.t+BigInt(b.dataset.jump)));
  $("scrub").oninput=e=>seek((BigInt(e.target.value)*branch().tip+BigInt(e.target.max)/2n)/BigInt(e.target.max));
  $("reset").onclick=()=>seek(0n);
  $("tip").onclick=()=>seek(branch().tip);
  $("seek").onclick=find;
  $("fork").onclick=fork;
  $("verify").onclick=verify;
  $("window").onchange=invalidate;
  $("inspect").onclick=$("trace").onclick=open;
  $("branch").onchange=e=>{
    play(false);
    active=Number(e.target.value);
    const b=branch();
    state=b.log.at(state.t);
    if(state.t>b.tip)b.tip=state.t;
    show("message",b.name+" selected at tick "+num(state.t)+".");
    show("receipt","History restored");
    record();
    invalidate();
    render();
  };
  $("go").onsubmit=e=>{
    e.preventDefault();
    const value=$("tick").value.trim();
    if(!/^\d+$/.test(value)){
      show("receipt","Enter a nonnegative whole tick.");
      return;
    }
    seek(BigInt(value));
    $("tick").value="";
  };
  $("guide").onclick=()=>{play(false);$("help").showModal()};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)play(false)});
  record();
  move(start);
  verify();
})();
