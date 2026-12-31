"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const set=(id,text)=>$(id).textContent=text;
  const dec=x=>x.toLocaleString("en-US"),hex=(x,len=1)=>x.toString(16).toUpperCase().padStart(len,"0");
  const el=(tag,t,c="")=>{const e=document.createElement(tag);e.textContent=t;e.className=c;return e};
  let b,a,z,k=0,n;
  for(const [j,v] of programs.entries())$("rom").add(new Option(v.family[0].toUpperCase()+v.family.slice(1)+" "+v.index,j));
  function rebuild(){
    b=Lab.create(programs[+$("rom").value],$("mode").value);
    $("focus").replaceChildren(...b.order.map((v,i)=>new Option("Stage "+(i+1)+" · RAM "+hex(v),i)));
    set("product",dec(b.peak));set("leaves",dec(b.rows));set("actions",dec(b.classes));
    set("actionA","Action "+b.a.id);set("actionB","Action "+b.b.id);
    const addr=b.order[b.stage],live=b.a.id!==b.b.id;
    set("loopLabel",live?"Round 1 terminal · different actions":"Round 1 terminal · same action");
    let note="At clock "+dec(b.first)+", stage "+(b.stage+1)+" holds "+hex(b.a.before.ram[addr])+" in A and "+hex(b.b.before.ram[addr])+" in B before delivery. ";
    note+=live?"The bit changes the write to stage 1. The next round takes "+dec(b.a.second)+" clocks in A and "+dec(b.b.second)+" in B.":
      "A later SET overwrites that bit’s contribution. Both chips finish the write in the same state. Choose Before write to see the difference.";
    set("meaning",note);
    pick("first");
  }
  function stage(){
    $("focus").value=String(k);
    for(const id of ["a","b"])Array.from($(id).children).forEach((e,j)=>e.setAttribute("aria-pressed",String(j===k)));
    const addr=b.order[k],t=$("details");
    set("caption","Stage "+(k+1)+" uses RAM "+hex(addr)+". Values are hexadecimal. Counts are decimal.");
    t.replaceChildren();
    const values=[
      ["","Start A","Start B"],
      ["Initial digit",hex(b.a.start.ram[addr]),hex(b.b.start.ram[addr])],
      ["Current digit",hex(a.states[0].ram[addr]),hex(z.states[0].ram[addr])],
      ["PC · R3–R0 · flags",...[a,z].map(q=>{const s=q.states[0];return hex(s.pc,2)+" · "+hex(s.regs,4)+" · "+hex(s.flags)})],
      ["Partial clocks",dec(a.work.partial),dec(z.work.partial)],
      ["Transfer count",...[a,z].map(q=>dec(q.counts.reduce((x,y)=>x+y,0n)))],
      ["Orbit in rounds",dec(b.a.period),dec(b.b.period)],
      ["Scalar tail",dec(a.work.steps),dec(z.work.steps)]
    ];
    for(const [i,line] of values.entries())for(const [j,v] of line.entries())
      t.append(el(i&&j?"b":"span",v,i&&line[1]!==line[2]&&j===1?"accent":""));
  }
  function paint(){
    const d=b.order.filter(i=>a.states[0].ram[i]!==z.states[0].ram[i]).length;
    set("difference",d+" / 16 digits differ");
    for(const [id,r] of [["a",a],["b",z]]){
      const cells=$(id);
      cells.style.setProperty("--width",16);
      cells.replaceChildren(...b.order.map((x,j)=>{
        const digit=hex(r.states[0].ram[x]),change=a.states[0].ram[x]!==z.states[0].ram[x];
        const key=el("button","",change?"diff":"");
        key.append(el("small",String(j+1).padStart(2,"0")),el("b",digit));
        key.setAttribute("aria-label","Stage "+(j+1)+", digit "+digit);
        key.onclick=()=>{k=j;stage()};
        return key;
      }));
    }
    set("time",dec(a.elapsed));set("rounds",dec(a.work.rounds));set("other",dec(z.elapsed));set("roundsB",dec(z.work.rounds));
    $("metrics").classList.toggle("wide",a.elapsed>=10n**18n||a.work.rounds>=10n**18n);
    $("prev").disabled=n===0n;
    set("verified","✓  Both endpoints verified");
    stage();
  }
  function run(){
    try{
      $("error").hidden=true;
      const v=$("target").value.trim().replaceAll(",","");
      if(!/^[0-9]{1,128}$/.test(v))throw Error("Use a nonnegative integer with up to 128 digits.");
      const round=$("unit").value==="rounds";
      n=BigInt(v);
      a=b.a.ask(round,n);z=b.b.ask(round,n);
      $("result").hidden=false;
      paint();
    }catch(e){
      $("result").hidden=true;$("error").hidden=false;set("error",e.message);set("verified","");a=z=null;
    }
  }
  function pick(name){
    $("unit").value=name==="again"?"rounds":"clocks";
    $("target").value=String(({before:b.first-1n,first:b.first,again:2n,wide:10n**100n})[name]);
    k=name==="before"||$("mode").value==="dead"?b.stage:0;
    run();
  }
  function shift(x){
    const v=$("target").value.trim().replaceAll(",","");
    if(/^[0-9]{1,128}$/.test(v)){
      const value=BigInt(v)+x;
      $("target").value=String(value<0n?0n:value);
    }
    run();
  }
  $("controls").onsubmit=e=>{e.preventDefault();run()};
  for(const name of ["rom","mode"])$(name).onchange=rebuild;
  $("unit").onchange=run;
  $("target").oninput=()=>{$("result").hidden=true;set("verified","");$("prev").disabled=false};
  $("prev").onclick=()=>shift(-1n);
  $("next").onclick=()=>shift(1n);
  $("focus").onchange=()=>{k=+$("focus").value;stage()};
  for(const e of document.querySelectorAll("[data-pick]"))e.onclick=()=>pick(e.dataset.pick);
  function reset(){
    $("rom").value=String(programs.findIndex(v=>v.family==="payload"));
    $("mode").value="live";rebuild();
  }
  $("reset").onclick=reset;
  reset();
})();
