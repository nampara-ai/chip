"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const set=(id,text)=>$(id).textContent=text;
  const dec=x=>x.toLocaleString("en-US"),hex=(x,len=1)=>x.toString(16).toUpperCase().padStart(len,"0");
  const el=(tag,t,c="")=>{const e=document.createElement(tag);e.textContent=t;e.className=c;return e};
  let b,a,z,k=0,round,n,again,choose;
  for(let j=0;j<16;j++){
    if(j%2)$("step").add(new Option(j,j));
    $("seed").add(new Option(hex(j),j));
  }
  function rebuild(){
    b=Circuit.create(+$("width").value,+$("step").value,+$("seed").value);
    k=0;
    again=b.live.again<b.silent.again?b.live.again:b.silent.again;
    resetPolicy();
    $("focus").replaceChildren(...b.order.map((v,i)=>new Option("Stage "+(i+1)+" · RAM "+hex(v),i)));
    pick("first");
  }
  function stage(){
    $("focus").value=String(k);
    for(const id of ["live","silent"])Array.from($(id).children).forEach((e,j)=>e.setAttribute("aria-pressed",String(j===k)));
    const addr=b.order[k],t=$("details");
    set("caption","Stage "+(k+1)+" uses RAM "+hex(addr)+". It started at "+hex(b.start.ram[addr])+".");
    t.replaceChildren();
    const values=[
      ["","Wire active","Wire muted"],
      ["Selected digit",...([a,z].map(q=>hex(q.states[0].ram[addr])))],
      ["Stage stores",dec(a.counts[k]),dec(z.counts[k])],
      ["Guest clocks",dec(a.elapsed),dec(z.elapsed)],
      ["Rounds",dec(a.work.rounds),dec(z.work.rounds)],
      ["Partial clocks",dec(a.work.partial),dec(z.work.partial)],
      ["PC · R3–R0 · flags",...[a,z].map(q=>{const v=q.states[0];return hex(v.pc,2)+" · "+hex(v.regs,4)+" · "+hex(v.flags)})],
      ["RAM period",dec(b.live.period),dec(b.silent.period)],
      ["Scalar steps",dec(a.work.steps),dec(z.work.steps)]
    ];
    for(const [i,line] of values.entries())for(const [j,v] of line.entries())
      t.append(el(i&&j?"b":"span",v,i&&line[1]!==line[2]&&j===1?"accent":""));
  }
  function paint(){
    const d=b.order.filter(i=>a.states[0].ram[i]!==z.states[0].ram[i]).length;
    set("difference",d+" / "+b.width+" digits differ");
    for(const [id,r] of [["live",a],["silent",z]]){
      const cells=$(id);
      cells.style.setProperty("--width",b.width);
      cells.replaceChildren(...b.order.map((x,j)=>{
        const digit=hex(r.states[0].ram[x]),change=a.states[0].ram[x]!==z.states[0].ram[x];
        const key=el("button","",change?"diff":"");
        key.append(el("small",String(j+1).padStart(2,"0")),el("b",digit));
        key.setAttribute("aria-label","Stage "+(j+1)+", digit "+digit);
        key.onclick=()=>{k=j;stage()};
        return key;
      }));
    }
    set("engine",b.live.method==="rank"?"Direct rank":"Context");
    set("contexts",b.k===1?"1 state":b.k+" states");
    set("loopLabel","Stage "+b.width+" to 1 · XOR + conditional add");
    const action="At clock "+dec(b.first)+", stage "+b.width+" sees "+hex(b.r)+" in the first digit. ";
    set("meaning",action+(b.k===1?"The low bit is clear on every handoff. Both paths coincide.":
      "The active circuit leaves "+hex(b.live.root)+" there and the muted copy leaves "+hex(b.silent.root)+
      ". Their next carries reach stage 2 in rounds "+dec(b.live.again)+" and "+dec(b.silent.again)+", respectively."));
    set("time",dec(a.elapsed));set("rounds",dec(a.work.rounds));set("fires",dec(a.counts.at(-1)));set("nodes",a.work.inspected);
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
      round=$("unit").value==="rounds";n=BigInt(v);
      a=b.live.ask(round,n);z=b.silent.ask(round,n);
      $("result").hidden=false;
      paint();
    }catch(e){
      $("result").hidden=true;$("error").hidden=false;set("error",e.message);set("verified","");a=z=null;
    }
  }
  function pick(name){
    $("unit").value=name==="period"||name==="reenter"?"rounds":"clocks";
    $("target").value=String(({first:b.first,reenter:again,period:b.live.period,large:1n<<48n,wide:10n**100n})[name]);
    k=name==="reenter"?1:0;run();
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
  for(const name of ["width","seed","step"])$(name).onchange=rebuild;
  $("unit").onchange=run;
  $("target").oninput=()=>{$("result").hidden=true;set("verified","");$("prev").disabled=false};
  $("prev").onclick=()=>shift(-1n);
  $("next").onclick=()=>shift(1n);
  $("focus").onchange=()=>{k=+$("focus").value;stage()};
  for(const e of document.querySelectorAll("[data-pick]"))e.onclick=()=>pick(e.dataset.pick);
  function resetPolicy(){
    choose=b.policy(+$("hint").value,$("estimator").value==="revised");
    set("choice","Choose a clock budget to see the compiler decision.");
  }
  $("clear").onclick=resetPolicy;
  $("hint").onchange=resetPolicy;
  $("estimator").onchange=resetPolicy;
  for(const e of document.querySelectorAll("[data-run]"))e.onclick=()=>{
    try{
      const d=choose(+e.dataset.run);
      const path=d.decision==="dense"?"Scalar":d.ready?"Reused "+b.live.method:"Built "+b.live.method;
      set("choice","Call "+d.call+" · "+path+" · Verified endpoint. "+(d.reason==="marginal"?"Request within the minimum query price.":"Estimated setup "+dec(d.price)+
        " scalar clocks. Prior credit "+dec(d.credit)+". Estimated saving "+dec(d.rent)+" per call over "+dec(d.horizon)+" call(s)."));
    }catch(err){set("choice",err.message)}
  };
  function reset(){
    $("hint").value="0";$("estimator").value="original";
    $("width").value="16";$("step").value="5";$("seed").value="5";rebuild();
  }
  $("reset").onclick=reset;
  reset();
})();
