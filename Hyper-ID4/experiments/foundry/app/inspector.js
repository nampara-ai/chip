"use strict";

function inspector(factory){
  const $=id=>document.getElementById(id);
  const show=(id,value)=>$(id).textContent=value;
  const hex=(v,n=1)=>v.toString(16).padStart(n,"0").toUpperCase();
  const format=n=>n.toLocaleString("en-US");
  const operations=["NOP","ADD","SUB","AND","OR","XOR","NOT","SHL","SHR","LDI","MOV","LD","ST","JZ","JC","JMP"];
  const flags=["Z","C","N","V"];
  const picker=$("routine"),slider=$("instruction");
  let image,trace,call,equations;

  function decode(byte){
    const k=byte>>4,x=byte&15;
    const op=operations[k];
    if(k===0&&!x)return op;
    if(k>=1&&k<=8||k===10){
      const second=k>=6&&k<=8&&!(x&3)?"":", R"+(x&3);
      return op+" R"+(x>>2)+second;
    }
    return op+" "+(k>=13&&(x&8)?x-16:x);
  }

  function row(label,value,previous){
    return '<div class="'+(value!==previous?"changed":"")+'"><span>'+label+"</span><strong>"+hex(value)+"</strong></div>";
  }

  function render(i){
    const state=trace[i],before=trace[i-1]??state;
    const terminal=i===trace.length-1;
    $("rewind").disabled=$("back").disabled=i===0;
    $("step").disabled=$("end").disabled=terminal;
    slider.value=String(i);
    show("progress",i+" / "+(trace.length-1));
    show("pc","PC "+hex(state.pc,2));
    show("operation",terminal?"Routine complete":"Next   "+decode(image.rom[state.pc]));
    show("equation",terminal?"Output nibbles ready":equations[state.pc]);
    const listing=$("listing"),line=listing.children[state.pc];
    listing.querySelector("[aria-current]")?.removeAttribute("aria-current");
    line.setAttribute("aria-current","step");
    listing.scrollTop=line.offsetTop-(listing.clientHeight-line.offsetHeight)/2;
    const regs=flags.map((_,j)=>row("R"+j,(state.regs>>>(4*j))&15,(before.regs>>>(4*j))&15));
    const bits=flags.map((f,j)=>row(f,(state.flags>>j)&1,(before.flags>>j)&1));
    $("regs").innerHTML=regs.concat(bits).join("");
    $("ram").innerHTML=Array.from(state.ram,(x,j)=>row(hex(j),x,before.ram[j])).join("");
    const abi=(labels,start)=>labels.map((name,j)=>"["+hex(start+j)+"] "+name+" = "+hex(state.ram[start+j])).join("\n");
    show("inputs","IN\n"+abi(image.inputs,0));
    show("outputs","OUT"+(terminal?"":" · pending")+"\n"+abi(image.outputs,8));
  }

  function prepare(){
    slider.max=String(trace.length-1);
    render(0);
  }

  function configure(){
    const args=Array.from($("arguments").querySelectorAll("select"),s=>Number(s.value));
    trace=factory.trace(image.name,args);
    picker.value=String(factory.images.indexOf(image));
    show("origin","Custom inputs");
    prepare();
  }

  function parameters(){
    const inputs=image.inputs.map((key,i)=>{
      const label=document.createElement("label"),select=document.createElement("select");
      for(let j=0;j<image.radices[i];j++)select.add(new Option(hex(j),j));
      select.value=String(trace[0].ram[i]);
      select.onchange=configure;
      label.append(key,select);
      return label;
    });
    $("arguments").replaceChildren(...inputs);
  }

  function select(){
    const live=picker.value==="call";
    image=live?factory.images.find(x=>x.name===call.name):factory.images[Number(picker.value)];
    trace=live?factory.trace(call.name,call.inputs):factory.trace(image.name);
    const lane=live?(call.lane===null?"Packer":"Feed "+String.fromCharCode(65+call.lane)):"";
    show("origin",live?lane+" · factory tick "+format(call.t):"Example inputs");
    show("metadata",image.rom.length+" bytes  ·  "+format(image.rows)+" table rows  ·  "+
      image.min+(image.min===image.max?"":" to "+image.max)+" ID4 clocks per call");
    let stores=0;
    equations=image.rom.map((byte,pc)=>{
      if(pc===image.rom.length-1)return "";
      const [target,op,...args]=image.equations[stores];
      if((byte>>4)===12)stores++;
      return target+" ← "+op+"("+args.join(", ")+")";
    });
    if(stores!==image.equations.length)throw Error("ROM source map does not cover all stores");
    $("listing").innerHTML=Array.from(image.rom,(byte,pc)=>
      "<div><span>"+hex(pc,2)+"</span><b>"+hex(byte,2)+"</b>"+decode(byte)+"</div>").join("");
    parameters();
    prepare();
  }

  picker.onchange=select;
  slider.oninput=()=>render(Number(slider.value));
  $("step").onclick=()=>render(Number(slider.value)+1);
  $("back").onclick=()=>render(Number(slider.value)-1);
  $("rewind").onclick=()=>render(0);
  $("end").onclick=()=>render(trace.length-1);

  return capture=>{
    call=capture;
    const options=factory.images.map((x,i)=>new Option("Routine · "+x.name,String(i)));
    if(call)options.unshift(new Option("Last call · "+call.name,"call"));
    picker.replaceChildren(...options);
    $("parameters").open=false;
    $("inspector").showModal();
    $("inspector").scrollTop=0;
    select();
  };
}
