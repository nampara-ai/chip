"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const text=(id,x)=>$(id).textContent=x;
  const hex=(x,n=1)=>x.toString(16).toUpperCase().padStart(n,"0");
  const dec=x=>x.toLocaleString("en-US");
  const el=(name,x,cls="")=>{const e=document.createElement(name);e.textContent=x;e.className=cls;return e};
  const aligned=()=>$("alignment").value==="join";
  const read=()=>{
    const s=$("clock").value.trim().replaceAll(",","");
    if(!/^-?\d{1,128}$/.test(s))throw Error("Enter a whole number up to 128 digits.");
    return BigInt(s);
  };
  let model;
  function problem(e){
    $("error").hidden=false;text("error",e.message);
    $("readout").hidden=true;text("verified","");text("equal","");
  }
  function paint(value){
    const {u,v,same}=model.compare(value,aligned()),a=u.states[0],b=v.states[0];
    const changed=a.ram.filter((x,j)=>x!==b.ram[j]).length;
    $("error").hidden=true;$("readout").hidden=false;
    $("prev").disabled=value===(aligned()?model.min:0n);
    text("verified","✓  Both endpoints verified");
    text("equal",same?"All 92 bits agree":"States differ");
    text("different",changed+" / 16 digits differ");
    function row(id,name,x,y){
      const cls=x!==y?"diff":"";
      $(id).append(el("span",name),el("b",x,cls),el("b",y,cls));
    }
    $("metrics").replaceChildren();
    row("metrics","Position","A · original","B · edited");
    for(const [label,f] of [
      ["Clocks",q=>dec(q.elapsed)],["Rounds",q=>dec(q.work.rounds)],["Transfers",q=>dec(Lab.total(q))],
      ["PC",q=>hex(q.states[0].pc,2)],["R3 to R0",q=>hex(q.states[0].regs,4)],["Flags",q=>hex(q.states[0].flags)],
      ["Public mask",q=>hex(q.hits[0])]
    ])row("metrics",label,f(u),f(v));
    $("memory").replaceChildren(...a.ram.map((x,i)=>{
      const card=el("div","",x===b.ram[i]?"":"changed");
      card.append(el("small",hex(i)),el("b",hex(x),"first"),el("b",hex(b.ram[i]),"second"));
      return card;
    }));
    $("wires").replaceChildren();
    row("wires","Wire","A","B");
    u.counts.forEach((x,i)=>row("wires",String(i+1),dec(x),dec(v.counts[i])));
    const diff=Lab.total(v)-Lab.total(u);
    const past=v.hits[0]||u.hits[0]?"Public delivery stopped at least one run. ":"";
    const desc=diff===0n?"Both runs have the same total transfer count.":
      "Run "+(diff>0n?"B":"A")+" has recorded "+dec(diff>0n?diff:-diff)+" extra transfer"+(diff===1n||diff===-1n?"":"s")+".";
    text("receipt",past+desc+" "+(v.work.shared?"B reused A’s indexed future.":"B used its own prefix."));
  }
  function jump(align,value){
    $("alignment").value=align?"join":"absolute";
    text("unit",align?"Clocks from match":"Clock target");
    $("clock").value=String(value);
    try{paint(value)}catch(e){problem(e)}
  }
  function load(){
    try{
      const item=programs[Number($("rom").value)],edit=$("edit").value,pub=$("stop").value==="public";
      const p=model=Lab.prepare(item,edit,pub),hit=!!p.link;
      $("lab").hidden=false;$("event").hidden=!pub;
      $("meeting").disabled=!hit;
      $("alignment").options[0].disabled=!hit;
      text("meet",hit?"First shared boundary":"Separate paths");
      text("cost","Run A built "+p.first+" intervals");
      text("cutA",hit?dec(p.other)+" clocks":"Original");
      text("cutB",hit?dec(p.start)+" clocks":"Edited");
      $("merge").style.display=hit?"":"none";
      $("split").style.display=hit?"none":"";
      text("reuse",p.built+" of "+p.full+" intervals");
      text("suffix","built for B with sharing");
      const diff=p.before.ram.flatMap((v,i)=>v===p.after.ram[i]?[]:[i]);
      const msg=diff.length===1?"RAM "+hex(diff[0])+" starts at "+hex(p.before.ram[diff[0]])+" in A and "+hex(p.after.ram[diff[0]])+" in B. ":
        edit==="flags"?"B starts with one flag flipped. ":edit==="scratch"?"B starts with a register bit flipped. ":"B starts at a stored point inside A. ";
      const delta=p.start-p.other;
      const words=delta>0n?"B reaches the same state "+dec(delta)+" clocks later.":delta<0n?
        "B reaches the same state "+dec(-delta)+" clocks earlier.":"Both runs arrive together.";
      text("story",msg+(hit?words+" Each keeps its own transfer history.":"That bit survives every return. Each run builds its own index."));
      jump(hit,0n);
    }catch(e){$("lab").hidden=true;problem(e)}
  }
  programs.forEach((x,j)=>$("rom").add(new Option(x.name,j)));
  for(const id of ["rom","edit","stop"])$(id).onchange=load;
  $("alignment").onchange=()=>jump(aligned(),aligned()?0n:model.start);
  $("form").onsubmit=e=>{e.preventDefault();try{paint(read())}catch(x){problem(x)}};
  $("clock").oninput=()=>{$("readout").hidden=true;text("verified","");text("equal","");$("prev").disabled=false};
  $("begin").onclick=()=>jump(false,0n);
  $("meeting").onclick=()=>jump(true,0n);
  $("hundred").onclick=()=>jump(aligned(),10n**100n);
  $("event").onclick=()=>jump(!!model.link,model.stop-model.start);
  for(const [id,n] of [["next",1n],["prev",-1n]])$(id).onclick=()=>{
    try{const v=read()+n;if(v.toString().replace("-","").length>128)throw Error("Input exceeds 128 digits.");jump(aligned(),v)}catch(e){problem(e)}
  };
  function reset(){
    $("rom").value="0";$("edit").value="slow";$("stop").value="quiet";load();
  }
  $("reset").onclick=reset;
  reset();
})();
