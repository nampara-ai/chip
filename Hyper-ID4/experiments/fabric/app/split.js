"use strict";
const $ = id => document.getElementById(id);
const presets = {
  training: {rounds:4, cue:30, stages:[["Work",90],["Recover",45],["Walk",60]]},
  focus: {rounds:2, cue:0, stages:[["Focus",1500],["Break",300]]},
  quick: {rounds:2, cue:2, stages:[["Ready",2],["Go",3],["Rest",1]]}
};
const colors = ["#ccfc73","#ffc296","#a6d8ff","#ebc1ff","#ffdc7a","#92e3d7"];
const pad = x => String(x).padStart(2,"0");
const ms = t => pad(Math.floor(t/60))+":"+pad(t%60);
const fmt = t => t >= 3600 ? pad(Math.floor(t/3600))+":"+ms(t%3600) : ms(t);
const stageTime = s => {
  const m = /^(\d{1,4}):([0-5]\d)$/.exec(s);
  return m ? Number(m[1])*60 + Number(m[2]) : 0;
};
let cfg, plan, edges, length, tick=0, origin=0, playing=false, active=-1;
let generation=0, pending, audio, sound=false, flashUntil=0;
function node(tag,value,cls) {
  const e=document.createElement(tag);
  if (cls) e.className=cls;
  e.textContent=value;
  return e;
}
function load(config) {
  $("rounds").value=config.rounds;
  $("cue").value=config.cue;
  $("stages").replaceChildren();
  for (const [label,seconds] of config.stages) row(label,seconds);
  changed();
}
function row(label,seconds) {
  const item=node("div","","row");
  const name=node("input","");
  name.maxLength=36;
  name.value=label;
  const duration=node("input","","duration");
  duration.value=ms(seconds);
  duration.title="Minutes and seconds, for example 03:30";
  const del=node("button","×");
  del.onclick=()=>{item.remove();changed()};
  item.append(node("i",""),name,duration,del);
  $("stages").append(item);
}
function rows() { return [...$("stages").children] }
function lock() {
  for(const x of $("editor").querySelectorAll("button,input,select")) x.disabled=playing;
  if(rows().length===1) rows()[0].lastChild.disabled=true;
  $("add").disabled=playing || rows().length>=12;
  for(const id of ["play","reset","skip","seek","csv"]) $(id).disabled=!plan;
}
function changed() {
  clearTimeout(pending);
  const version=++generation;
  plan=null;
  tick=0;
  active=-1;
  lock();
  $("note").textContent="";
  $("status").textContent="Updating";
  $("phase").textContent="Session";
  $("time").textContent="00:00";
  $("time").classList.remove("wide");
  $("ring").style.strokeDashoffset=0;
  $("play").textContent="Start";
  $("seek").value=0;
  for(const id of ["timeline","summary","stats","segments","next","total","lap","pulse","elapsed"]) $(id).replaceChildren();
  const stages=rows().map((r,i)=>{
    const [dot,name,time,remove]=r.children;
    dot.style.background=colors[i%colors.length];
    name.setAttribute("aria-label","Stage "+(i+1)+" name");
    time.setAttribute("aria-label","Stage "+(i+1)+" duration");
    remove.setAttribute("aria-label","Remove stage "+(i+1));
    return [name.value.trim(),stageTime(time.value.trim())];
  });
  const rounds=$("rounds").valueAsNumber, cue=$("cue").valueAsNumber;
  const fail = text => { $("note").textContent=text; $("status").textContent="Check session" };
  if (!Number.isInteger(rounds)||rounds<1||rounds>99) return fail("Enter 1 to 99 rounds.");
  if (!Number.isInteger(cue)||cue<0||cue>65535) return fail("Enter 0 to 65,535 whole seconds between cues.");
  if (stages.some(([label])=>!label)) return fail("Give each stage a name.");
  if (stages.some(([,s])=>s<1||s>65535)) return fail("Enter a duration from 00:01 to 1092:15 in minutes and seconds.");
  const durations=stages.map(s=>s[1]);
  if (rounds*durations.reduce((a,b)=>a+b)>86400) return fail("Limit the session to 24 hours.");
  cfg={rounds,cue,stages};
  pending=setTimeout(async()=>{
    try {
      const p=await makeSchedule({rounds,cue,durations});
      if(version!==generation)return;
      plan=p;
      edges=plan.events.filter(e=>e[3]);
      length=edges.at(-1)[0]/plan.rate;
      $("seek").max=length;
      $("total").textContent=fmt(length);
      $("summary").textContent=edges.length+" stages · "+plan.events.filter(e=>e[4]).length+" cues · "+fmt(length)+" total";
      $("stats").textContent="Two Hyper-ID4 timers · "+plan.rate+" guest clocks per second · "+plan.routed+" stage messages. "+plan.details;
      for(const e of edges){
        const segment=node("span","");
        segment.style.flex=cfg.stages[e[1]][1];
        segment.style.background=colors[e[1]%colors.length];
        $("segments").append(segment);
      }
      try {localStorage.setItem("split-v1",JSON.stringify(cfg))}catch{}
      lock();
      draw();
    }catch{
      if(version===generation){plan=null;lock();fail(timerError)}
    }
  },160);
}
function after(events) {
  let a=0,b=events.length;
  while(a<b){
    const m=(a+b)>>1;
    if(events[m][0]<=tick*plan.rate)a=m+1;
    else b=m;
  }
  return a;
}
function schedule(i) {
  const box=$("timeline");
  box.replaceChildren();
  const list=plan.events;
  const start=Math.min(i,Math.max(0,list.length-6));
  for(const e of list.slice(start,start+40)){
    const row=node("div","","event");
    const name=cfg.stages[e[1]][0];
    const title=e[3]?name+" ends"+(e[4]?" + cue":""):"Cue";
    row.append(node("time",fmt(e[0]/plan.rate)),node("b",title),node("span","Round "+e[2]));
    box.append(row);
  }
  if(list.length>40)box.append(node("div","Showing a window of the schedule. Export for all events.","hint"));
  box.scrollTop=0;
}
function draw() {
  const i=after(edges),j=after(plan.events),end=i===edges.length;
  const e=edges[Math.min(i,edges.length-1)];
  const remaining=end?0:e[0]/plan.rate-tick;
  const time=fmt(Math.ceil(remaining));
  const state=end?"Complete":playing?"Running":tick?"Paused":"Ready";
  if($("status").textContent!==state)$("status").textContent=state;
  $("lap").textContent="Round "+e[2]+" / "+cfg.rounds;
  $("clock").style.setProperty("--accent",colors[e[1]%colors.length]);
  $("ring").style.strokeDashoffset=end?0:1-remaining/cfg.stages[e[1]][1];
  const name=end?"Session complete":cfg.stages[e[1]][0];
  if($("phase").textContent!==name)$("phase").textContent=name;
  $("time").classList.toggle("wide",time.length>5);
  $("time").textContent=time;
  $("next").textContent=end?fmt(length)+" elapsed":e[5]===15?"Last stage":"Next · "+cfg.stages[e[5]][0];
  $("elapsed").textContent=fmt(Math.floor(tick));
  $("seek").value=Math.floor(tick);
  $("skip").disabled=end;
  $("play").textContent=end?"Restart":playing?"Pause":tick?"Resume":"Start";
  if(active!==j){active=j;schedule(j)}
  if(!playing && tick!==length)flashUntil=0;
  if(performance.now()>flashUntil)$("pulse").textContent="";
}
function beep(edge) {
  if(!sound||!audio)return;
  const osc=audio.createOscillator(),gain=audio.createGain();
  const t=audio.currentTime;
  osc.frequency.value=edge?880:550;
  gain.gain.setValueAtTime(.08,t);
  gain.gain.exponentialRampToValueAtTime(.001,t+.22);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t+.23);
}
function update() {
  tick=Math.min(length,(performance.now()-origin)/1000);
  const j=after(plan.events);
  if(j>active){
    const e=plan.events[j-1];
    beep(e[3]);
    flashUntil=performance.now()+600;
    $("pulse").textContent=e[3]?(e[4]?"Stage + cue":"Stage"):"Cue";
  }
  if(tick===length){playing=false;lock()}
  draw();
}
function seek(t) {
  tick=Math.min(length,t);
  if(tick===length)playing=false;
  flashUntil=0;
  origin=performance.now()-tick*1000;
  lock();
  draw();
}
$("play").onclick=()=>{
  if(playing){update();playing=false}
  else {
    if(tick===length)seek(0);
    origin=performance.now()-tick*1000;
    playing=true;
    if(sound)audio.resume();
  }
  lock();
  draw();
};
$("sound").onclick=()=>{
  if(!sound) {
    if(!window.AudioContext){$("sound").textContent="Audio unavailable";return}
    audio??=new AudioContext();
    audio.resume();
  }
  sound=!sound;
  $("sound").setAttribute("aria-pressed",String(sound));
  $("sound").textContent=sound?"Sound on":"Sound off";
  if(sound)beep(false);
};
$("seek").oninput=e=>seek(e.currentTarget.valueAsNumber);
$("skip").onclick=()=>seek(edges[after(edges)][0]/plan.rate);
$("reset").onclick=()=>{playing=false;seek(0)};
$("editor").oninput=e=>{if(e.target.tagName==="INPUT")changed()};
$("preset").onchange=e=>{const key=e.target.value;if(key)load(presets[key]);e.target.value=""};
$("add").onclick=()=>{row("Stage "+(rows().length+1),60);changed();rows().at(-1).children[1].select()};
$("csv").onclick=()=>{
  const lines=["guest_clock,elapsed_seconds,round,stage,stage_end,cue,stage_name"];
  for(const [t,i,r,edge,pulse] of plan.events) {
    const name=cfg.stages[i][0].replace(/^[=+@-]/,"'$&").replaceAll('"','""');
    lines.push([t,t/plan.rate,r,i+1,edge,pulse,'"'+name+'"'].join(","));
  }
  const a=node("a","");
  a.href=URL.createObjectURL(new Blob([lines.join("\r\n")+"\r\n"],{type:"text/csv;charset=utf-8"}));
  a.download="split-schedule.csv";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
setInterval(()=>{
  if(playing)update();
  else if($("pulse").textContent && performance.now()>flashUntil)$("pulse").textContent="";
},50);
try{load(JSON.parse(localStorage.getItem("split-v1"))||presets.training)}catch{load(presets.training)}
