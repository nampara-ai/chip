"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const fmt=n=>n.toLocaleString("en-US");
  const hex=(x,n=1)=>x.toString(16).toUpperCase().padStart(n,"0");
  const text=(id,v)=>$(id).textContent=v;
  const get=(tag,value,cls)=>{
    const node=document.createElement(tag);
    if(value!==undefined)node.textContent=value;
    if(cls)node.className=cls;
    return node;
  };
  const input=()=>$("target").value.trim().replaceAll(",","");
  const program=$("program"),unit=$("unit"),watch=$("watch");
  const presetNodes=document.querySelectorAll("[data-t]");
  let version="",plan,detail=0,model;
  for(const [i,b] of Fixtures.entries()){
    const n=b.stages.slice(0,-1).filter(x=>x.gate).length;
    program.add(new Option("ROM "+i+" · "+n+" carry gate"+(n===1?"":"s"),String(i)));
  }
  function same(a,b){
    const s=a.states[0],t=b.states[0];
    const eq=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
    return s.regs===t.regs&&s.pc===t.pc&&s.flags===t.flags&&eq(s.ram,t.ram)&&
      a.elapsed===b.elapsed&&eq(a.hits,b.hits)&&eq(a.counts,b.counts);
  }
  function cell(label,value,changed){
    const node=get("b",undefined,changed?"changed":"");
    node.append(get("small",label),value);
    return node;
  }
  function log(v){
    return v===0n?0:Math.log10(1+Number(v));
  }
  function explain(){
    const {cert,board,q}=model;
    const st=cert.stages[detail],v=board.start.ram[st.digit],row=st.rows[v];
    for(const [i,n] of Array.from($("chain").children).entries()){
      n.classList.toggle("selected",i===detail);
      n.setAttribute("aria-pressed",String(i===detail));
    }
    const path=row.more?"continues to stage "+(detail+2):"returns to the entry PC";
    text("detail","Stage "+(detail+1)+" reads RAM "+hex(st.digit)+". Its initial input "+hex(v)+
      " is outlined in amber. On first activation it writes "+hex(row.next)+" and "+path+
      " after "+row.cost+" clocks in a quiet traversal. Stores observed so far total "+fmt(q.counts[detail])+".");
  }
  function paint(){
    const {board,q,cert,bounds,orbit,byRound}=model;
    const s=q.states[0],a=board.start,work=q.work;
    text("status",q.hits[0]?"Paused at first store":"Target reached");
    text("checked","✓  Arithmetic cross-check passed");
    text("elapsed",fmt(q.elapsed));text("rounds",fmt(work.rounds));
    document.querySelector(".numbers").classList.toggle("large",q.elapsed>=10n**18n);
    text("tail",fmt(work.steps));
    text("candidates",byRound?"Direct":fmt(work.bracket+1n));
    text("probes",work.probes);
    $("registers").replaceChildren(cell("PC",hex(s.pc,2),false),...Array.from({length:4},(_,k)=>
      cell("R"+k,hex((s.regs>>>(4*k))&15),false)),cell("ZCNV",[1,2,4,8].map(v=>Number(!!(s.flags&v))).join(""),false));
    $("memory").replaceChildren(...s.ram.map((v,i)=>cell(hex(i),hex(v),v!==a.ram[i])));
    const max=Math.max(1,...q.counts.map(log));
    $("chain").replaceChildren(...cert.stages.map((st,j)=>{
      const row=get("button",undefined,"row grid");
      row.type="button";
      row.addEventListener("click",()=>{detail=j;explain()});
      const dots=get("span",undefined,"squares");
      for(const [i,r] of st.rows.entries()){
        const point=get("i",undefined,r.more?"pulse":"");
        if(i===a.ram[st.digit])point.classList.add("start");
        point.title="Input "+hex(i)+" → "+hex(r.next)+" · "+r.cost+" clocks · "+(r.more?"continue":"return");
        dots.append(point);
      }
      const bar=get("span",undefined,"bar"),fill=get("em");
      fill.style.width=100*log(q.counts[j])/max+"%";
      bar.append(fill,fmt(q.counts[j]));
      row.append(get("span",String(j+1).padStart(2,"0")),get("span",hex(st.digit)),dots,
        get("span",st.rows.filter(r=>r.more).length+"/16"),bar);
      return row;
    }));
    explain();
    text("math","The compiler proved "+(cert.stages.length*16)+" local transitions. Each full return takes between "+
      cert.min+" and "+cert.max+" clocks. The cumulative cost bound limits any clock search from this state to "+
      fmt(bounds.width+1n)+" possible round counts. This request used "+work.probes+" cost probes and "+
      fmt(work.steps)+" scalar instructions. Round requests use direct evaluation.");
    text("orbit",orbit.firstPublicRound===null?
      "After "+fmt(orbit.prefix)+" initial rounds the full state repeats every "+fmt(orbit.period)+
      " rounds, consuming "+fmt(orbit.clocks)+" guest clocks per period.":
      "The first public store occurs in round "+fmt(orbit.firstPublicRound)+".");
    $("error").hidden=true;$("result").hidden=false;
  }
  function evaluate(){
    try{
      const v=input(),ram=$("ram").value;
      if(!/^[0-9]{1,128}$/.test(v))throw Error("Enter a whole number with up to 128 digits.");
      if(!/^[0-9a-fA-F]{16}$/.test(ram))throw Error("Enter all 16 RAM digits in hexadecimal.");
      const byRound=unit.value==="round",target=BigInt(v);
      const board=structuredClone(Fixtures[Number(program.value)]);
      board.start.ram=Array.from(ram,x=>parseInt(x,16));
      board.devices[0].publish=watch.value===""?0n:1n<<BigInt(watch.value);
      const key=program.value+"/"+watch.value;
      if(key!==version){
        plan=Cascade.compile(board.devices,board.wires,"cascade");
        version=key;
      }
      const states=[board.start];
      const q=byRound?plan.measureBig(states,target):plan.runBig(states,target);
      if(!same(q,Reference.query(board,byRound,target)))throw Error("Arithmetic checks disagree. Results withheld.");
      model={board,q,byRound,cert:plan.certificate(states),bounds:plan.bounds(states),orbit:plan.orbit(states)};
      paint();
      for(const b of presetNodes)b.classList.toggle("active",b.dataset.u===unit.value&&target===preset(b));
    }catch(e){
      text("error",e.message);
      $("error").hidden=false;$("result").hidden=true;
    }
  }
  const preset=b=>(b.dataset.t==="100"?10n:2n)**BigInt(b.dataset.t);
  function load(){
    const b=Fixtures[Number(program.value)];
    $("ram").value=b.start.ram.map(n=>hex(n)).join("");
    watch.replaceChildren(new Option("No pause",""),...b.stages.map((s,i)=>new Option("Stage "+(i+1)+" · RAM "+hex(s.digit),String(i))));
    detail=0;evaluate();
  }
  function reset(){
    program.value=String(Fixtures.findIndex(b=>b.stages.slice(0,-1).every(x=>x.gate)));
    unit.value="clock";$("target").value=String(1n<<48n);load();
  }
  $("controls").onsubmit=e=>{e.preventDefault();evaluate()};
  $("reset").onclick=reset;program.onchange=load;unit.onchange=watch.onchange=evaluate;
  for(const button of presetNodes)button.onclick=()=>{
    unit.value=button.dataset.u;$("target").value=String(preset(button));evaluate();
  };
  for(const [k,delta] of [["prev",-1n],["next",1n]])$(k).onclick=()=>{
    if(/^[0-9]{1,128}$/.test(input())){
      const x=BigInt(input())+delta;
      if(x>=0n&&x<10n**128n)$("target").value=String(x);
    }
    evaluate();
  };
  reset();
})();
