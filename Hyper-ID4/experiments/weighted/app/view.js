"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const {presets,example,machine,hex,nibble,describe,cost,exact,verify,maxClock,maxRounds}=ClockOracle;
  const nf=new Intl.NumberFormat("en-US");
  const fmt=x=>nf.format(x);
  const icons={
    reset:"M3 4v6h6 M3.8 10a8.5 8.5 0 1 1 .8 6",
    help:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 5 2.2C12 12.6 12 13 12 14 M12 17h.01",
    code:"m7 6-6 6 6 6 M17 6l6 6-6 6 M14 4l-4 16",
    minus:"M5 12h14",plus:"M5 12h14 M12 5v14",
    arrow:"M4 12h16 M13 5l7 7-7 7",
    prev:"M15 5l-7 7 7 7",next:"M9 5l7 7-7 7",
    close:"M5 5l14 14 M5 19 19 5",match:"M4 12l5 5L20 6"
  };
  function icon(name){
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const path=document.createElementNS(svg.namespaceURI,"path");
    for(const [key,val] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":true}))
      svg.setAttribute(key,val);
    path.setAttribute("d",icons[name]);svg.append(path);
    return svg;
  }
  for(const node of document.querySelectorAll("[data-icon]"))node.replaceWith(icon(node.dataset.icon));
  const put=(id,value)=>$(id).textContent=value;
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    node.textContent=text;
    return node;
  }
  const policies={auto:"Auto",auto2:"Auto 2",weighted:"Weighted",projection:"Projection",dispatch:"Dispatch",dense:"Dense",sparse:"Sparse",project:"Projection"};
  let lab,uses=0,reads=0;
  const devices=board=>[{rom:board.rom,watches:[],publish:0n}];
  if(typeof ClockSelection!=="undefined")document.querySelector("[data-policy=auto2]").hidden=false;
  const init=(board,policy)=>policy==="auto2"?
    ClockSelection.compile(devices(board),[],"auto",{uses}):Weighted.compile(devices(board),[],policy,{uses});
  const limit=(b,u)=>b.preset<0?(u==="clock"?65536:256):(u==="clock"?maxClock:maxRounds);
  function preflight(board){
    const p=init(board,"weighted"),n=131072,expected=exact(board,"clock",n);
    const short=p.run([board.start],n);
    if(!verify(short,expected)||!short.work.folded)throw Error("The long-range preflight failed. Choose a smaller deadline.");
  }
  function show(board,unit,target,policy,replace=false){
    const current=lab&&board.rom===lab.board.rom&&policy===lab.policy&&!replace;
    const plan=current?lab.plan:init(board,policy);
    const expected=exact(board,unit,target);
    const long=expected.clock>1048576;
    const ready=current&&lab.ready;
    if(long&&!ready)preflight(board);
    const query=unit==="clock"?plan.run([board.start],target):plan.measure([board.start],target);
    const match=verify(query,expected);
    reads=current?reads+1:1;
    lab={board,unit,target,policy,expected,plan,query,match,ready:ready||long};
    render();
  }
  function start(index){
    const board=example(index),n=4096+presets[index].offset;
    const t=cost(board,n)+Math.floor((cost(board,n+1)-cost(board,n))/2);
    show(board,"clock",t,lab?.policy||"weighted");
  }
  function safe(action,id="error"){
    $(id).hidden=true;
    try{action();return true}
    catch(err){
      put(id,err.message||String(err));
      $(id).hidden=false;
      $("dirty").hidden=true;
      return false;
    }
  }
  function selectClock(target){
    safe(()=>show(lab.board,"clock",target,lab.policy));
  }
  function parse(hexText,count,name,exactLen=false){
    const input=hexText.trim();
    if(!/^[0-9a-f]+$/i.test(input)||input.length>count||exactLen&&input.length!==count)
      throw Error("Enter "+(exactLen?"exactly ":"one to ")+count+" hexadecimal digit"+(count>1?"s":"")+" for "+name+".");
    return parseInt(input,16);
  }
  function submit(delta=0,top=false){
    const u=$("unit").value;
    let b=lab.board;
    if(b.preset>=0){
      const v=parse($("seed").value,b.preset===2?2:3,"the initial value");
      if(v!==b.value)b={...example(b.preset,v),rom:b.rom};
    }
    const raw=$("cursor").value.trim();
    if(!top&&!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(raw))throw Error("Enter a whole number in decimal.");
    const cap=limit(b,u);
    const target=top?cap:Number(raw.replaceAll(",",""))+delta;
    if(target<0||target>cap)throw Error("Choose a value from 0 to "+fmt(cap)+".");
    show(b,u,target,lab.policy);
  }
  function render(){
    const {board:b,unit,target,query,expected:r,match}=lab;
    const custom=b.preset<0;
    $("program").value=custom?"3":String(b.preset);
    $("unit").value=unit;
    $("seed").value=custom?"ROM":hex(b.value,b.preset===2?2:3);
    $("seed").disabled=custom;
    $("seed").parentNode.classList.toggle("locked",custom);
    $("cursor").value=target;
    $("cursor").classList.toggle("long",String(target).length>10);
    $("minus").disabled=target===0;
    $("plus").disabled=target===limit(b,unit);
    $("max").title="Inspect "+fmt(limit(b,unit))+" "+(unit==="clock"?"clocks":"rounds");
    put("amountLabel",unit==="clock"?"Clock deadline":"Round target");
    $("dirty").hidden=true;$("error").hidden=true;
    put("clock",fmt(query.elapsed));put("rounds",fmt(r.rounds));
    put("offsetLabel",r.blocked?"After cut":"Into this "+(r.current.cut?"interval":"round"));
    put("offset",r.blocked?fmt(r.fallback):fmt(r.clock-r.start)+" / "+r.current.bytes.length);
    $("clock").parentNode.parentNode.classList.toggle("long",r.clock>=1000000000);
    paintChart(r);paintPath(r);paintState();paintPlan();
    if(!match){
      put("error","Compiler and reference disagree. Check the state and clock accounting. The chart shows the independent trace.");
      $("error").hidden=false;
    }
  }
  function paintChart(r){
    const chart=$("chart");
    chart.replaceChildren();$("tip").hidden=true;
    const bars=r.bars,peak=Math.max(...bars.map(b=>b.cost));
    const top=Math.ceil(peak/4)*5;
    for(let k=0;k<=4;k++){
      const row=el("div","","gridline");
      row.append(el("span",k*top/5));
      row.style.bottom=k*20+"%";chart.append(row);
    }
    chart.style.gridTemplateColumns="repeat("+Math.max(6,bars.length)+",1fr)";
    for(const b of bars){
      const btn=el("button","","bar");
      const title=(b.cut?"Cut":"Round "+fmt(b.n+1))+" · "+b.cost+" clocks · Starts at "+fmt(b.start);
      btn.setAttribute("aria-label",title);
      btn.disabled=b.disabled;
      btn.style.setProperty("--height",100*b.cost/top+"%");
      if(b.n===r.rounds){
        btn.append(el("b",b.cost));btn.setAttribute("aria-current","true");
      }
      const open=()=>{$("tip").hidden=false;put("tip",title)};
      const close=()=>$("tip").hidden=true;
      btn.onmouseenter=open;btn.onfocus=open;btn.onmouseleave=close;btn.onblur=close;
      btn.onclick=()=>selectClock(b.start);chart.append(btn);
    }
    const first=bars[0],last=bars.at(-1);
    put("roundWindow",last.cut?"Trace ends at 256-clock cut":"Rounds "+fmt(first.n+1)+" to "+fmt(last.n+1));
    put("span",fmt(last.start+last.cost-first.start)+" clocks shown");
  }
  function paintPath(r){
    const start=r.window??r.start,steps=r.current.bytes,cursor=r.clock-start;
    const prev=r.bars.find(b=>b.n===r.rounds-1),next=r.bars.find(b=>b.n===r.rounds+1);
    $("prev").disabled=!prev||prev.disabled;
    $("next").disabled=!next||next.disabled;
    $("prev").onclick=()=>selectClock(prev.start);
    $("next").onclick=()=>selectClock(next.start);
    if(r.fallback){
      const prevStart=Math.max(start-16,r.start),nextStart=start+16;
      $("prev").disabled=false;
      $("prev").onclick=()=>selectClock(prevStart);
      $("next").disabled=nextStart>limit(lab.board,"clock");
      $("next").onclick=()=>selectClock(nextStart);
    }
    put("pathTitle",r.fallback?"After the cut":r.current.cut?"Cut after 256 clocks":"Round "+fmt(r.rounds+1));
    const path=$("path");
    path.replaceChildren();
    const first=Math.max(0,Math.min(cursor-7,steps.length-16)),end=Math.min(steps.length,first+16);
    path.style.setProperty("--cols",Math.min(end-first,16));
    path.classList.toggle("multi",end-first>8);
    for(let i=first;i<end;i++){
      const {pc,op}=steps[i],t=start+i,ins=describe(op);
      const btn=el("button","","pathpoint"+(i<cursor?" done":""));
      btn.append(el("span",hex(pc,2),"pc"),el("span",ins.word));
      btn.title="Clock "+fmt(t)+" · PC "+hex(pc,2)+" · "+ins.word+" "+ins.arg;
      btn.setAttribute("aria-label",btn.title);
      btn.disabled=t>limit(lab.board,"clock");
      if(i===cursor)btn.setAttribute("aria-current","true");
      btn.onclick=()=>selectClock(t);
      path.append(btn);
    }
    const explanation=r.blocked?"Reached a 256-clock cut. ":steps.length>16?"Showing part of the path. ":"";
    $("equation").replaceChildren(document.createTextNode(explanation+"Start "+fmt(start)+" + "+cursor+" elapsed = "),
      el("b",fmt(r.clock)+" clocks"));
  }
  function paintState(){
    const {board,query,match,expected:r}=lab;
    const s=query.states[0],op=board.rom[s.pc],instruction=describe(op);
    put("pc",hex(s.pc,2));put("opcode",hex(op,2));
    put("nextOp",(instruction.word+" "+instruction.arg).trim());
    $("match").replaceChildren(icon(match?"match":"close"),document.createTextNode(match?"92 bits match":"Mismatch"));
    $("match").classList.toggle("bad",!match);
    function cells(id,labels,values,initial,titles){
      const root=$(id);
      root.replaceChildren();
      values.forEach((v,i)=>{
        const box=el("div","","cell"+(v===initial[i]?"":" changed"));
        box.append(el("small",labels[i]),el("span",hex(v)));
        box.title=(titles?.[i]||labels[i])+" · Initially "+hex(initial[i]);
        root.append(box);
      });
    }
    const unpack=(v,n,bit)=>Array.from({length:n},(_,i)=>bit?(v>>i)&1:nibble(v,i));
    cells("regs",["R0","R1","R2","R3"],unpack(s.regs,4),unpack(board.start.regs,4));
    cells("flags",["Z","C","N","V"],unpack(s.flags,4,true),unpack(board.start.flags,4,true),["Zero","Carry","Negative","Overflow"]);
    cells("ram",s.ram.map((_,i)=>hex(i)),s.ram,board.start.ram);
    put("reference",r.method+" check. Green cells differ from the initial state.");
  }
  function time(ns){
    const [factor,unit]=ns>=1e9?[1e9,"s"]:ns>=1e6?[1e6,"ms"]:ns>=1e3?[1e3,"µs"]:[1,"ns"];
    return fmt(Number((ns/factor).toFixed(1)))+" "+unit;
  }
  function crossover(d){
    if(!Number.isFinite(d.breakEven))return "Unreached";
    return fmt(d.breakEven)+(d.breakEven===1?" query":" queries");
  }
  function paintPlan(){
    const {policy,query,unit}=lab;
    const w=query.work,mode=w.mode;
    const amount=[w.steps,w.compiled||0,w.folded];
    const total=amount.reduce((x,y)=>x+y);
    for(const b of document.querySelectorAll("[data-policy]")){
      b.setAttribute("aria-pressed",String(policy===b.dataset.policy));
    }
    put("mode",policies[mode]||mode);
    $("coverage").replaceChildren();
    ["explicit","generated","folded"].forEach((name,i)=>{
      const id=i===1?"compiled":name;
      put(id,fmt(amount[i]));
      $(id).classList.toggle("long",amount[i]>=1000000000);
      const part=el("div","",name);
      part.style.width=(total?100*amount[i]/total:0)+"%";
      $("coverage").append(part);
    });
    const decision=w.decision;
    const reason=w.saturated?"Rule limit · Dispatch suffix":unit==="round"?"Weighted round measurement":
      (policy==="auto"||policy==="auto2")?policies[policy]+" · "+(decision?.reason||"Selected by the compiler"):
      (policies[policy]||policy)+" requested";
    put("reason",reason+" · "+fmt(reads)+(reads===1?" query":" queries")+" on this plan");
    const forecast=decision?.chosen==="dispatch"||!Number.isFinite(decision?.saving)?
      "Dispatch baseline":"Est. "+time(Math.abs(decision.saving))+
        (decision.saving<0?" above":" below")+" Dispatch"+
        (Number.isFinite(decision.breakEven)?" · Break-even at "+crossover(decision):"");
    put("forecast",forecast);
  }
  function details(title,children){
    put("detailTitle",title);$("body").replaceChildren(...children);$("details").showModal();
  }
  function diagnose(){
    const {query,board}=lab,{work:w}=query,d=w.decision||{};
    const second=lab.policy==="auto2"&&lab.unit==="clock";
    const cap=second?ClockSelection.cap:WeightedPrices.max;
    const list=el("dl","");
    const items=[
      ["ROM period in bytes",board.period],["Plan requests",reads],[w.saturated?"Weighted prefix rounds":"Completed rounds",w.rounds],
      [w.saturated?"Dispatch suffix clocks":"Partial clocks",w.partial],["256-clock cuts",w.cuts],["Fresh rules",w.builds],["Rule applications",w.reuses],
      ["Compositions",w.compositions],["Top level",w.top],["Folded rounds",w.skippedRounds],["Observed period in clocks",w.periodClocks||undefined],
      ["Forecast model",second?"Auto 2":"Original"],["Decision",d.reason],["Request horizon",d.horizon??lab.target],["Model limit in clocks",cap],
      [lab.policy==="auto2"&&!second?"Forecast requests":"Remaining requests",d.uses],["Latest engine call (ns)",d.actual],["Total estimate (ns)",d.estimate],["Setup estimate (ns)",d.setup],
      ["Saving over Dispatch (ns)",d.saving],["Sustained break-even",d.breakEven===undefined?undefined:d.chosen==="dispatch"?"Baseline":crossover(d)]
    ];
    for(const [label,v] of items)if(typeof v==="string"||Number.isFinite(v))
      list.append(el("dt",label),el("dd",typeof v==="string"?v:fmt(v)));
    const field=el("label","Expected plan uses · 0 for unknown");
    const input=el("input","");input.type="number";input.required=true;input.min="0";input.max="1000000";input.id="uses";input.value=uses;field.append(input);
    const action=el("button","Apply hint and rebuild","outline");
    action.onclick=()=>{
      const n=input.valueAsNumber;
      if(!Number.isInteger(n)||n<0||n>1000000){input.reportValidity();return}
      $("details").close();
      safe(()=>{uses=n;show(board,lab.unit,lab.target,lab.policy,true)});
    };
    const description=second?"Auto 2 uses the revised decision tree. Above the training limit it requests Weighted.":
      lab.policy==="auto2"?"Round targets use Weighted and its single-call forecast. Auto 2 counts this request toward the plan.":
      "The original forecast caps its input at the calibration limit.";
    details("Planner detail",[el("p",description+" Forecasts cover remaining requests and setup. Negative savings predict a loss. A new hint starts a fresh plan."),list,field,action]);
  }
  function guide(){
    details("Using Clockwork",[
      el("h3","Choose a target"),el("p","A clock deadline stops after exactly that many guest instructions. A round ends when the program counter first returns to its entry position modulo the repeating ROM tile. A round target sums the costs of the requested complete rounds."),
      el("h3","Trace a path"),el("p","Select a bar to jump to the start of a round. Select an instruction below it to stop just before it executes. The first row on each tile is its hexadecimal address. Amber marks the next instruction. Green marks completed instructions."),
      el("h3","Check all 92 bits"),el("p","An independent model calculates each preset’s round cost and endpoint. A separate scalar interpreter evaluates partial rounds and checks the final state by single stepping through deadlines up to 1,048,576 clocks. Larger stops use the formula plus the partial round. The chart uses this independent trace."),
      el("h3","Try another program"),...presets.map(x=>el("p",x.name+". "+x.description)),
      el("h3","Compare execution"),el("p","Compare the original Auto selector with Auto 2 on the same clock deadline. A strategy change starts a fresh plan. Compiled and folded counts describe the guest clocks covered by each method. The forecast compares the remaining plan cost with Dispatch. Break-even estimates how many similar requests justify setup. Planner detail shows measured work and lets you provide an expected reuse count. Queries start from the same initial machine and reuse the chosen plan.")
    ]);
  }
  function openEditor(){
    const b=lab.board,s=b.start;
    $("rom").value=b.bytes.map(v=>hex(v,2)).join(" ");
    $("tile").checked=b.repeat;
    $("startPC").value=hex(s.pc,2);$("startFlags").value=hex(s.flags);
    $("startRegs").value=hex(s.regs,4);$("startRAM").value=s.ram.map(v=>hex(v)).join("");
    $("editError").hidden=true;
    $("romDialog").showModal();
  }
  function load(){
    const input=$("rom").value.replace(/\s+/g,"");
    if(!/^[0-9a-f]+$/i.test(input)||input.length%2)throw Error("Supply pairs of hexadecimal digits.");
    const bytes=input.match(/../g).map(d=>parseInt(d,16));
    const ram=$("startRAM").value.trim();
    if(!/^[0-9a-f]{16}$/i.test(ram))throw Error("Enter exactly sixteen RAM digits.");
    const state={pc:parse($("startPC").value,2,"PC"),flags:parse($("startFlags").value,1,"flags"),
      regs:parse($("startRegs").value,4,"registers",true),ram:Array.from(ram,x=>parseInt(x,16))};
    const board=machine(bytes,$("tile").checked,state);
    show(board,"clock",0,lab.policy,true);
    $("romDialog").close();
  }
  $("controls").onsubmit=e=>{e.preventDefault();safe(()=>submit())};
  $("editor").onsubmit=e=>{e.preventDefault();safe(load,"editError")};
  $("max").onclick=()=>safe(()=>submit(0,true));
  $("minus").onclick=()=>safe(()=>submit(-1));
  $("plus").onclick=()=>safe(()=>submit(1));
  $("edit").onclick=openEditor;
  $("diagnose").onclick=diagnose;
  $("guide").onclick=guide;
  $("reset").onclick=()=>safe(()=>{uses=0;lab=null;start(0)});
  for(const b of document.querySelectorAll("[data-close]"))b.onclick=()=>b.closest("dialog").close();
  for(const b of document.querySelectorAll("[data-policy]"))b.onclick=()=>safe(()=>show(lab.board,lab.unit,lab.target,b.dataset.policy));
  $("program").onchange=()=>{
    const idx=Number($("program").value);
    if(idx===3){$("program").value=String(lab.board.preset<0?3:lab.board.preset);openEditor()}
    else safe(()=>start(idx));
  };
  $("unit").onchange=()=>{
    const u=$("unit").value,t=u==="clock"?lab.expected.clock:lab.expected.rounds+Number(lab.expected.blocked);
    const cap=limit(lab.board,u);
    if(!safe(()=>show(lab.board,u,Math.min(cap,t),lab.policy)))$("unit").value=lab.unit;
    else if(t>cap){
      put("error","The previous stop exceeds the round limit. Showing the maximum of "+fmt(cap)+" rounds.");
      $("error").hidden=false;
    }
  };
  for(const id of ["seed","cursor"])$(id).oninput=()=>{
    $("dirty").hidden=false;$("error").hidden=true;
    $("cursor").classList.toggle("long",$("cursor").value.length>10);
    $("minus").disabled=false;$("plus").disabled=false;
  };
  safe(()=>start(0));
})();
