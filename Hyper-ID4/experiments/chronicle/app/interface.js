"use strict";
(()=>{
  const $=id=>document.getElementById(id),show=(id,x)=>$(id).textContent=String(x);
  const num=n=>n.toLocaleString("en-US"),sum=a=>a.reduce((x,y)=>x+y);
  const factory=ChronicleFactory.create(ChronicleFactory.demo()),c=factory.config[0];
  const draw=drawPlant($("diagram"),c);
  const lanes=["A","B","C"];
  const names=["Feed A","Feed B","Feed C","Shared packer"];
  const events={full:"Buffer filled",blocked:"Parcel rejected",shipped:"Parcel shipped"};
  const start=2800n;
  const day=8640000n;
  const branches=[{log:factory.history(),name:"Original",tip:start}];
  let current=0,state=branches[0].log.at(start),playing=false,last=0,carry=0,loop,compareAt=0;
  const branch=()=>branches[current];
  const shape=s=>{
    const x=s.cells[0],shipped=sum(x.shipped);
    return {shipped,q:sum(x.q),blocked:sum(x.blocked),slots:shipped+x.idle};
  };
  const proof=(s,ok=false)=>{
    $("proof").classList.toggle("valid",ok);
    show("proof",s);
  };
  const note=s=>show("message",s);
  const duration=t=>{
    const part=(n,p)=>String(n%p).padStart(2,"0");
    return (t>=day?num(t/day)+" d  ":"")+part(t/360000n,24n)+":"+part(t/6000n,60n)+":"+part(t/100n,60n)+"."+part(t,100n);
  };
  const compare=()=>{
    $("comparisons").innerHTML=branches.map((b,i)=>{
      const z=shape(i===current?state:b.log.at(state.t));
      return `<tr class="${i===current?"current":""}"><td>${b.name}</td><td>${num(z.shipped)}</td><td>${z.q}</td><td>${num(z.blocked)}</td></tr>`;
    }).join("");
    compareAt=performance.now();
  };
  function ledger(){
    const rows=branch().log.entries();
    $("branch").replaceChildren(...branches.map((b,i)=>new Option(b.name,String(i),false,i===current)));
    show("editCount",rows.length+" edit"+(rows.length===1?"":"s"));
    $("edits").innerHTML=rows.length?rows.reverse().map(({t,edit:e})=>`<button data-time="${t}"><span>${num(t)}</span>${names[e.lane??3]} · ${e.enabled?"Opened":"Held"}</button>`).join(""):"<p>Opening or holding a gate records the decision here.</p>";
    $("edits").querySelectorAll("button").forEach(b=>b.onclick=()=>seek(BigInt(b.dataset.time)));
  }
  function render(){
    const {t}=state,s=state.cells[0],z=shape(state),limit=branch().tip||1n;
    draw(state);
    show("shipped",num(z.shipped));
    show("blocked",num(z.blocked));
    show("buffer",z.q+" / "+sum(c.lanes.map(x=>x.capacity)));
    show("util",z.slots?String(z.shipped*1000n/z.slots/10n)+"."+String(z.shipped*1000n/z.slots%10n)+"%":"N/A");
    $("blocked").classList.toggle("warn",z.blocked>0n);
    for(const k of ["blocked","shipped"])$(k).classList.toggle("compact",$(k).textContent.length>9);
    show("turn",lanes[s.turn]);
    show("bus",s.bus.toString(2).padStart(4,"0"));
    show("time",num(t));
    show("clockLabel",duration(t));
    show("tip",num(branch().tip));
    const steps=limit<10000n?limit:10000n;
    $("scrub").max=String(steps);
    $("scrub").value=Number((t*steps+limit/2n)/limit);
    $("scrub").style.setProperty("--position",($("scrub").value*100/Number(steps))+"%");
    $("scrub").setAttribute("aria-valuetext",num(t)+" ticks");
    $("marks").innerHTML=branch().log.entries().map(x=>`<span style="left:${Number(x.t*10000n/limit)/100}%" title="Operator edit at ${num(x.t)}"></span>`).join("");
    $("previous").disabled=t===0n;
    [...s.enabled,s.packing].forEach((on,i)=>{
      const v=i<3?c.lanes[i]:c;
      const label=(i<3?s.q[i]+"/"+v.capacity+" · ":"")+v.period+" ticks";
      show("period"+i,label);
      show("gate"+i,on?"Open":"Held");
      $("gate"+i).setAttribute("aria-checked",String(on));
    });
    if(!playing||performance.now()-compareAt>=150)compare();
  }
  function play(on){
    playing=on;
    cancelAnimationFrame(loop);
    show("status",on?"Running":"Paused");
    $("statusLight").style.background=on?"#77ebc5":"#ffc475";
    $("play").innerHTML=on?'<svg viewBox="0 0 16 16"><path d="M2 1H6V15H2ZM10 1H14V15H10Z"/></svg>Pause':'<svg viewBox="0 0 16 16"><path d="M3 1L15 8 3 15Z"/></svg>Play';
    carry=0;last=performance.now();
    if(on)loop=requestAnimationFrame(frame);
    else compare();
  }
  function receipt(work){
    if(work.repeatedCellTicks)proof(num(work.repeatedCellTicks)+" repeated cell ticks");
    else if(work.scheduled)proof("Event scheduler · "+num(work.blocks)+" event ticks");
    else proof("Clock projection · "+num(work.blocks)+" evaluated blocks");
  }
  function move(to){
    const b=branch();
    if(to>=state.t&&state.t>=b.log.info().last){
      const r=factory.advance(state,to-state.t);
      state=r.state;
      receipt(r.work);
    }else{
      state=b.log.at(to);
      proof("History restored at tick "+num(to));
    }
    if(to>b.tip)b.tip=to;
    render();
  }
  function seek(t){
    play(false);
    move(t<0n?0n:t);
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
  function fork(){
    play(false);
    const next={log:branch().log.fork(state.t),name:"Fork "+branches.length,tip:state.t};
    current=branches.push(next)-1;
    note(next.name+" shares the recorded history through tick "+num(state.t)+".");
    ledger();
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
    note((auto?branch().name+" created. ":"")+names[i]+(enabled?" opened":" held")+" at tick "+num(state.t)+".");
    ledger();render();
    proof("Intervention recorded");
  }
  function find(){
    play(false);
    const event=$("event").value;
    const log=branch().log,end=state.t+day;
    const deadlines=new Set(log.entries().map(row=>row.t).filter(t=>t>state.t&&t<=end));
    deadlines.add(end);
    let s=state;
    for(const t of deadlines){
      const r=factory.advance(s,t-s.t,{cell:0,event});
      if(r.hit){
        const {hit}=r;
        move(hit.t);
        note(events[hit.event]+" on "+hit.lanes.map(i=>lanes[i]).join(", ")+" at tick "+num(hit.t)+". Step back one tick to intervene.");
        return;
      }
      s=log.at(t);
    }
    note("No matching event in the next simulated day. Clock unchanged.");
  }
  function verify(){
    play(false);
    const log=branch().log;
    const a=state.t>360000n?state.t-360000n:0n;
    let test=log.at(a);
    for(const {t,edit} of log.entries())if(t>a&&t<=state.t){
      test=factory.edit(factory.reference(test,t-test.t).state,edit);
    }
    test=factory.reference(test,state.t-test.t).state;
    const asText=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v.toString()+"n":v);
    const ok=asText(test)===asText(state);
    proof(ok?"Matched event replay · "+num(state.t-a)+" ticks":"Replay mismatch at tick "+num(state.t),ok);
  }
  $("gates").innerHTML=names.map((name,i)=>`<div class="gate"><div class="gateName"><span style="color:${["#ffc475","#72c9ff","#ceafff","#77ebc5"][i]}">${lanes[i]||"P"}</span><div><b>${name}</b><small id="period${i}"></small></div></div><button role="switch" aria-label="${name}" id="gate${i}" aria-checked="true"></button></div>`).join("");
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
  $("branch").onchange=e=>{
    play(false);
    current=Number(e.target.value);
    const b=branch();
    state=b.log.at(state.t);
    if(state.t>b.tip)b.tip=state.t;
    note(b.name+" selected at tick "+num(state.t)+".");
    ledger();render();
    proof("History restored");
  };
  $("go").onsubmit=e=>{
    e.preventDefault();
    const value=$("tick").value.trim();
    if(!/^\d+$/.test(value)){
      proof("Enter a nonnegative whole tick.");
      return;
    }
    seek(BigInt(value));
    $("tick").value="";
  };
  $("guide").onclick=()=>{play(false);$("help").showModal()};
  document.addEventListener("visibilitychange",()=>{if(document.hidden)play(false)});
  ledger();play(false);render();proof("Ready to inspect");
})();
