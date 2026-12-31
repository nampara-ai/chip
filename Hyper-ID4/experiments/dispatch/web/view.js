"use strict";
(()=>{
const $=id=>document.getElementById(id);
const icons={
 save:"M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6",
 folder:"M3 18V5h7l2 3h8v3M3 19l3-8h16l-3 8Z",
 reset:"M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6",
 help:"M12 2.5a9.5 9.5 0 1 1-.1 0M9.5 9c0-4 6-4 6-.2 0 2.6-3.4 2.5-3.4 5M12 17h.01",
 train:"M6 17h12q2 0 2-3V7q0-4-4-4H8Q4 3 4 7v7q0 3 2 3M4 10h16M8 14h.1M16 14h.1M8 17l-4 4m12-4 4 4M12 3v7",
 swap:"M3 8h17l-4-4m5 12H4l4 4",
 plus:"M4 12h16M12 4v16",minus:"M4 12h16",
 fit:"M4 10V4h6M14 4h6v6M20 14v6h-6m-4 0H4v-6",
 play:"M7 4v16l13-8Z",pause:"M7 4v16M17 4v16",
 step:"M4 5v14l11-7Z M19 5v14",
 back:"M5 6v12M18 6v12l-9-6Z",end:"M19 6v12M6 6v12l9-6Z",
 prev:"M15 6l-6 6 6 6",next:"M9 6l6 6-6 6",route:"M4 12h5c4 0 4-6 8-6h3m-3-3 3 3-3 3M9 12c4 0 4 6 8 6h3m-3-3 3 3-3 3",
 pulse:"M2 12h5l3-9 4 18 3-9h5"
};
function icon(k){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'}
document.querySelectorAll("[data-i]").forEach(el=>el.innerHTML=icon(el.dataset.i));
const names=["Pine Ridge","West Fork","Stone Mill","Orchard","Hillcrest","East Fork","East Quay","Harbor"];
const xy=[[120,175],[353,134],[362,420],[100,410],[843,152],[610,131],[593,427],[846,396]];
const paths=[
 [0,1,"M120 175C120 89 155 66 231 66H278Q353 66 353 134"],
 [1,2,"M353 134V191C353 233 315 237 315 281S362 331 362 371V420"],
 [2,3,"M362 420C362 477 337 509 278 509H210Q100 509 100 410"],
 [3,0,"M100 410C100 342 52 351 52 294S120 247 120 175"],
 [4,5,"M843 152Q843 66 754 66H680Q610 66 610 131"],
 [5,6,"M610 131V175C610 232 658 237 658 288S593 340 593 384V427"],
 [6,7,"M593 427Q593 507 674 507H764Q846 507 846 396"],
 [7,4,"M846 396C846 348 911 345 911 285S843 233 843 189V152"],
 [1,6,"M353 134V154C353 268 593 302 593 406V427"],
 [5,2,"M610 131V146C610 257 362 319 362 400V420"]
];
const targets=xy.map((p,i)=>paths.filter(x=>x[0]===i).map(x=>x[1]));
const ink="#203e38",colors=["#d26b2c","#10867f"];
let map=$("map"),zoom=1,cx=480,cy=288;
function landscape(){
 let seed=6035;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pick=arr=>arr[Math.floor(rand()*arr.length)];
 const point=(x,y)=>Math.round(x)+' '+Math.round(y);
 let s=`<defs>
 <pattern id="crop" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V10" stroke="#eef3c5" opacity=".6" stroke-width="4"/></pattern>
 <pattern id="soil" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)"><path d="M0 0V13" stroke="#ffe4a2" stroke-width="7"/></pattern>
 <pattern id="waves" width="44" height="33" patternUnits="userSpaceOnUse"><path d="M2 5h12m8 18h7m6-6h5" stroke="#e5f9e9" opacity=".5" stroke-linecap="round" stroke-width="2"/></pattern>
 <g id="spruce"><ellipse cy="1" cx="2" rx="9" ry="3.7" fill="#405e3b" opacity=".21"/><path d="M0 2v-9" stroke="#795838" stroke-width="3"/><path d="M-8-3-4-11H-6L0-23 6-11H4L8-3Z" fill="currentColor"/><path d="M-8-3-4-11H-6L0-23-1-3Z" fill="#d2e594" opacity=".38"/></g>
 <g id="oak"><ellipse cy="1" cx="3" rx="10" ry="4" fill="#325f46" opacity=".19"/><path d="M0 2v-8" stroke="#866145" stroke-width="3"/><circle fill="currentColor" cy="-10" r="9"/><circle fill="#d9e98d" opacity=".55" cx="-2.5" cy="-12" r="6"/></g>
 <g id="roof"><path d="M-6 2h20l-3-6h-17Z" opacity=".22" fill="#787950"/><path d="M-9 0v-8H9v8Z" fill="#fff6d8"/><path d="M4 0v-7h5v7" fill="#d6b992"/><path d="M-11-7l5-8H6l5 8Z" fill="currentColor"/><path d="M-11-7l5-8H6l-5 8Z" fill="#fffef7" opacity=".2"/><path d="M-6 0v-5h3v5M0-2v-3h2v3" fill="#466267"/></g>
 <g id="peak"><path d="M-43 0 0-60 43 0Z" fill="#91ae8a"/><path d="M0-60 43 0H4Z" fill="#75988b"/><path d="M-17-36 0-60 16-37 8-41 3-36-4-41Z" fill="#f2edd2"/></g>
 </defs>
 <rect width="960" height="576" fill="#dce4b3"/>
 <path d="M0 0V315Q170 271 218 148T470 0M0 502Q105 356 239 460T563 576H0M960 0H535Q596 218 803 218L960 348" fill="#c5d7a3"/>
 <path d="M0 97Q140 150 174 0H0M870 0Q757 183 960 201V0M0 354Q94 417 48 576H0" fill="#adc99a"/>
 <path d="M609 377 688 327 807 397 717 526 619 516ZM326 37 426 0H287Z" fill="#e0e7b8"/>
 <path d="M150 117 234 78 305 120 273 215 177 227Z M8 275 175 246 147 321 0 364Z M654 241 795 125 887 188 806 323Z" fill="#d2de9a"/>
 <path d="M139 272 236 247 263 329 163 358Z M690 311 798 327 761 409 675 371Z M12 143 88 143 73 208 0 207Z" fill="#edca7e"/>
 <path d="M139 272 236 247 263 329 163 358Z M690 311 798 327 761 409 675 371Z M12 143 88 143 73 208 0 207Z" fill="url(#soil)"/>
 <path d="M161 363 266 338 295 433 186 460Z M656 169 764 114 789 187 683 247Z M827 211 931 153 960 219 867 267Z" fill="#c2d78c"/>
 <path d="M161 363 266 338 295 433 186 460Z M656 169 764 114 789 187 683 247Z M827 211 931 153 960 219 867 267Z" fill="url(#crop)"/>
 <g fill="none" stroke="#f5edcd" stroke-width="6">
 <path d="M0 260 227 212Q277 204 258 161L170 0M114 576 182 400 123 246M175 351 306 318 381 412M247 188 270 279 387 292"/>
 <path d="M707 0 790 95 654 172 809 397Q842 442 787 471L685 576M953 136 758 266 657 261 548 353M854 4 742 61 737 161 880 364"/>
 </g>`;
 for(let i=0;i<700;i++){
  const x=Math.round(rand()*960),y=Math.round(rand()*576);
  s+='<path d="M'+x+' '+y+'l-1-3m3 3 1-4" stroke="#849b62" opacity=".24" stroke-width="1.4"/>';
 }
 for(const [x,y,size] of [[67,100,1.2],[37,96,.7],[116,121,.85],[10,107,.6],[700,68,.7],[748,64,1.1],[797,75,.7]])s+='<use href="#peak" transform="translate('+point(x,y)+') scale('+size+')"/>';
 let objects=[];
 for(const [x,y,w,h,count] of [[46,124,102,35,32],[58,28,149,35,39],[200,42,80,23,21],[171,155,42,41,14],[290,193,47,57,17],[248,497,70,30,18],[399,378,32,55,13],[31,438,28,70,19],[98,553,99,23,32],[373,550,60,44,21],[398,72,45,82,29],[326,6,54,30,13],[598,33,56,38,18],[895,54,73,44,32],[930,173,63,65,36],[760,84,90,30,24],[649,439,56,41,15],[840,351,43,44,14],[535,231,31,24,11],[86,310,37,38,12],[258,382,39,39,9],[704,286,22,40,6],[288,293,26,34,9],[326,139,31,61,12],[215,222,41,28,9]]){
  for(let i=0;i<count;i++){
   const angle=rand()*Math.PI*2,dist=Math.sqrt(rand()),a=x+Math.cos(angle)*dist*w,b=y+Math.sin(angle)*dist*h;
   const oak=rand()<.24;
   objects.push([b,'<use href="#'+(oak?'oak':'spruce')+'" color="'+pick(oak?["#81ac66","#81a461","#749a67"]:["#346f58","#4d8761","#5e9563","#45805f"])+'" transform="translate('+point(a,b)+') scale('+(rand()*.6+.52).toFixed(2)+')"/>']);
  }
 }
 for(const [x,y,c,r] of [[127,126,3,2],[87,390,3,2],[203,248,2,1],[281,109,3,2],[292,421,3,2],[763,193,3,2],[694,420,3,2],[641,116,2,2],[842,456,3,2],[90,269,1,2],[712,259,3,1]]){
  for(let i=0;i<c*r;i++){
   const a=x+(i%c)*23+rand()*6-8,b=y+Math.floor(i/c)*19+rand()*5;
   objects.push([b,'<use href="#roof" color="'+pick(["#b86c44","#af5e3f","#748282","#658186"])+'" transform="translate('+point(a,b)+') scale('+(rand()*.31+.82).toFixed(2)+')"/>']);
  }
 }
 for(const o of objects.sort((a,b)=>a[0]-b[0]))s+=o[1];
 const river="M431-22C415 54 521 98 470 157C416 225 379 163 388 247C397 303 487 296 454 363C407 429 491 445 448 501L402 596H567C639 545 732 588 807 558C878 529 1002 547 986 389C883 359 902 467 827 488C748 486 762 449 708 465C648 481 633 529 564 500C512 482 558 399 549 350C536 276 464 260 526 215C565 177 612 135 567 70L528-22Z";
 s+='<path d="'+river+'" stroke="#f7e9b7" stroke-width="20" fill="#80c6bf"/><path d="'+river+'" fill="#83c7c6" stroke="#b7e3d1" stroke-width="8"/><path d="'+river+'" fill="url(#waves)"/>';
 s+=`<path d="M731 442v45h51v-12m-35 12v11M880 431v33h45v-12m-18 12v13" stroke="#bb8159" stroke-width="9" fill="none"/>
 <g fill="#faf3d8" stroke="#466e6d" stroke-width="2"><path d="M782 501h29l-6 8H788Z"/><path d="M515 117h24l-6 7h-14Z"/></g>
 <g fill="#fffbde"><path d="M797 497v-19l-12 19Z M528 114V98l-11 16Z"/></g>
 <g fill="#db7851"><path d="M800 497v-13l7 13Z M531 114V103l5 11Z"/></g>
 <g class="label" font-family="Georgia,serif" font-style="italic" font-size="18" fill="#417a82" letter-spacing="2">
 <text x="492" y="349" transform="rotate(76 492 349)">Slate River</text>
 <text x="839" y="527" transform="rotate(-19 839 527)">East Bay</text></g>
 <g class="label" transform="translate(36 42)" fill="#19473b"><text y="-15" font-size="13" text-anchor="middle" font-weight="700">N</text><path d="M0-10 8 14 0 8-8 14Z"/></g>`;
 return s;
}
const stroke=(d,color,w,extra="")=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" '+extra+'/>';
function rails(){
 return paths.map(([a,b,d])=>{
  const bridge=a===1&&b===6||a===5&&b===2;
  const active=stroke(d,"#fff7ce",19)+stroke(d,"#524f42",14,'stroke-dasharray="3 5"')+stroke(d,"#3d4540",10)+stroke(d,"#f4f1d1",7.2)+stroke(d,colors[a>>2],4.5,'id="road'+a+b+'"');
  const idle=stroke(d,"#f5eed3",13)+stroke(d,"#8d9981",6,'stroke-dasharray="6 5"');
  const deck=stroke(d,"#526a54",29)+stroke(d,"#be9b6a",24)+stroke(d,"#edcb90",22,'stroke-dasharray="3 4"');
  return '<g id="link'+a+b+'">'+(bridge?deck:"")+'<g class="active">'+active+'</g><g class="inactive">'+idle+'</g><path id="arrow'+a+b+'" d="M-5-7 4 0-5 7" stroke="#fff9df" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>';
 }).join("");
}
function stations(){
 return names.map((name,i)=>{
  const [x,y]=xy[i],w=30+name.length*9.4,above=i===1||i===5;
  const shift=above?-46:46;
  return `<g class="stop" role="button" tabindex="0" id="stop${i}" transform="translate(${x} ${y})">
   <g class="sign">
    <circle r="44" fill="transparent"/>
    <circle class="halo" r="33" stroke="#193e36" fill="#fff6cd" stroke-width="2.5"/>
    <circle cy="3" r="25" fill="#36402d" opacity=".22"/>
    <circle r="25" fill="#fffcef" stroke="#374434" stroke-width="1.5"/>
    <circle class="number" r="20" fill="${colors[i>>2]}"/>
    <text y="8" fill="white" font-size="23" text-anchor="middle" font-weight="800" class="num"></text>
    <g transform="translate(0 ${shift})">
      <rect x="${-w/2}" y="-14" width="${w}" height="28" rx="8" fill="#fffbeb" stroke="#889169" stroke-width="1"/>
      <text font-size="17" fill="#203d32" letter-spacing="-.4" y="6" font-weight="735" text-anchor="middle">${name}</text>
    </g>
    <g class="held" transform="translate(20 -18)">
     <circle fill="#9b332c" stroke="white" stroke-width="2" r="12"/>
     <path d="M-3-5v10M3-5v10" stroke="white" stroke-width="3"/>
    </g>
   </g>
  </g>`;
 }).join("");
}
function pose(path,t,len=path.getTotalLength()){
 const dist=len*t;
 const p=path.getPointAtLength(dist),q=path.getPointAtLength(dist+1);
 return "translate("+p.x.toFixed(2)+" "+p.y.toFixed(2)+") rotate("+(Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI).toFixed(2)+")";
}
map.innerHTML=landscape()+'<g id="rails">'+rails()+'</g><g id="rolling" pointer-events="none"></g><g>'+stations()+'</g>';
for(const [a,b] of paths)$("arrow"+a+b).setAttribute("transform",pose($("road"+a+b),.28));
const cars=[];
function animate(moves){
 cars.length=0;
 $("rolling").replaceChildren();
 for(const {from,to} of moves){
  const path=$("road"+from+to);
  for(let c=0;c<3;c++){
   const group=document.createElementNS("http://www.w3.org/2000/svg","g");
   const carriage=c===0?'<rect x="-16" y="-10" width="32" height="20" rx="6" fill="'+ink+'" stroke="#fff5dc" stroke-width="2"/><path d="M6-6h5v12H6Z" fill="#bbe7cf"/><path d="M-11-6H2V6H-11Z" fill="'+(from<4?"#ffab46":"#71d6bd")+'"/><path d="M15-5v3m0 4v3" stroke="#ffe384" stroke-width="3"/>':'<rect x="-13" y="-9" width="26" height="18" rx="3" fill="'+(c===2?"#fff1d7":colors[from>>2])+'" stroke="'+ink+'" stroke-width="2.3"/><path d="M-7-6V6 M0-6V6 M7-6V6" stroke="#193e36" opacity=".35" stroke-width="3"/>';
   group.innerHTML=carriage;
   $("rolling").prepend(group);
   cars.push({path,len:path.getTotalLength(),group,offset:c===0?30:c===1?-1:-29});
  }
 }
}
function place(frac){
 const t=frac*frac*(3-2*frac);
 for(const car of cars){
  const r=(t*(car.len+60)+car.offset-30)/car.len;
  car.group.style.display=r<0||r>.995?"none":"";
  if(r>=0&&r<=.995)car.group.setAttribute("transform",pose(car.path,r,car.len));
 }
}
function fit(x,y,z){
 zoom=Math.min(2.75,Math.max(1,z));
 const w=480/zoom,h=288/zoom;
 cx=Math.max(w,Math.min(960-w,x));cy=Math.max(h,Math.min(576-h,y));
 map.setAttribute("viewBox",[cx-w,cy-h,2*w,2*h].join(" "));
 map.classList.toggle("zoomed",zoom>1);
 $("fit").disabled=$("zoomOut").disabled=zoom===1;
 $("zoomIn").disabled=zoom>=2.75;
}
let selected=1;
$("zoomIn").onclick=()=>fit(zoom===1?xy[selected][0]:cx,zoom===1?xy[selected][1]:cy,zoom*1.5);
$("zoomOut").onclick=()=>fit(cx,cy,zoom/1.5<1.05?1:zoom/1.5);
$("fit").onclick=()=>fit(480,288,1);
let dragging=null,moved=false;
map.addEventListener("pointerdown",e=>{
 moved=false;
 if(zoom>1)dragging={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy};
});
map.addEventListener("pointermove",e=>{
 if(!dragging||dragging.id!==e.pointerId)return;
 const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
 if(!moved&&Math.hypot(dx,dy)<5)return;
 map.setPointerCapture(e.pointerId);
 moved=true;
 const scale=960/(map.clientWidth*zoom);
 fit(dragging.cx-dx*scale,dragging.cy-dy*scale,zoom);
});
map.onpointerup=map.onpointercancel=map.onlostpointercapture=()=>{dragging=null};
fit(480,288,1);
const sim=new Railway();
const saveKey="cedar-basin-v1";
let speed=1,playing=false,frame=0,period=1100,origin=0,lastSave=0,dirty=false;
let state=sim.read();
const number=x=>x.toLocaleString("en-US");
const total=()=>state.stations.reduce((a,s)=>a+s.queue,0);
const modeNames={dense:"Dense",sparse:"Sparse"};
const limit=10000000;
function renderMap(){
 for(const [i,q] of state.stations.entries()){
  const node=$("stop"+i),sel=i===selected;
  node.classList.toggle("active",sel);
  node.querySelector(".num").textContent=q.queue;
  node.querySelector(".held").style.display=q.open?"none":"";
  node.querySelector(".number").setAttribute("fill",q.open?colors[i>>2]:"#874438");
  node.setAttribute("aria-pressed",sel);
  node.setAttribute("aria-label",names[i]+", "+q.queue+" queued"+(q.open?"":", on hold"));
  const label=node.querySelector("rect");
  label.setAttribute("fill",sel?ink:"#fffced");
  label.parentNode.querySelector("text").setAttribute("fill",sel?"#fffceb":ink);
 }
 for(const [a,b] of paths){
  const active=state.stations[a].next===b;
  const node=$("link"+a+b);
  node.querySelector(".inactive").style.display=active?"none":"";
  node.querySelector(".active").style.display=active?"":"none";
  $("arrow"+a+b).style.display=active?"":"none";
 }
}
function range(el,value,max){
 el.max=max;el.value=value;
 el.style.setProperty("--value",(max>+el.min?100*(value-el.min)/(max-el.min):0)+"%");
}
function action(id,image,label){
 const el=$(id);
 el.querySelector("i").innerHTML=icon(image);
 el.querySelector("span").textContent=label;
}
function playback(){
 $("live").textContent=playing?"Running":"Paused";
 $("live").classList.toggle("running",playing);
 action("play",playing?"pause":"play",playing?"Pause":"Play");
 $("play").disabled=state.beat>=limit;
}
function metric(box,label,value){
 const node=document.createElement("div");
 node.className="metric";
 const title=document.createElement("span");
 title.textContent=label;
 const v=document.createElement("strong");
 v.textContent=number(value);
 node.append(title,v);
 $(box).append(node);
}
let lastOption=-1;
function inspector(){
 const station=state.stations[selected],west=selected<4;
 $("line").textContent=(west?"West":"East")+" line · "+(targets[selected].length===1?"Station":"Junction");
 $("line").classList.toggle("east",!west);
 $("station").textContent=names[selected];
 const readiness=station.remaining?station.remaining+(station.remaining===1?" beat":" beats")+" left":station.queue?"Ready":"Empty";
 $("status").textContent=(station.open?readiness:"On hold")+" · "+number(station.sent)+" sent";
 $("queue").textContent=station.queue;
 $("add").disabled=total()>=15;
 $("remove").disabled=!station.queue;
 if(document.activeElement!==$("dwell")||selected!==lastOption){
  range($("dwell"),station.dwell,12);
  $("duration").textContent=station.dwell+(station.dwell===1?" beat":" beats");
 }
 if(lastOption!==selected){
  $("targets").replaceChildren();
  for(const id of targets[selected]){
   const b=document.createElement("button");
   b.textContent=names[id];
   b.dataset.id=id;
   b.disabled=targets[selected].length===1;
   b.onclick=()=>{if(state.stations[selected].next!==id)edit({next:id})};
   $("targets").append(b);
  }
  lastOption=selected;
 }
 for(const b of $("targets").children){
  const on=+b.dataset.id===station.next;
  b.setAttribute("aria-pressed",on);
 }
 $("hold").classList.toggle("held",!station.open);
 action("hold",station.open?"pause":"play",station.open?"Hold departures":"Open departures");
}
function render(){
 const {beat,end,stations,work}=state;
 if(beat>=limit)playing=false;
 $("fleet").textContent=total();
 $("transfers").textContent=number(stations.reduce((n,s)=>s.sent+n,0));
 $("step").disabled=beat>=limit;
 $("start").disabled=beat===0;
 $("finish").disabled=end===beat;
 for(const button of document.querySelectorAll("[data-jump]"))button.disabled=beat>=limit;
 if(document.activeElement!==$("beat"))$("beat").value=beat;
 $("end").textContent="/ "+number(end);
 range($("seek"),beat,end);
 $("seek").disabled=!end;
 $("clocks").textContent=number(beat*sim.clocksPerBeat)+" clocks";
 $("visibility").value=state.visibility;
 $("policy").textContent=work.clocks?modeNames[work.mode]:"Ready";
 $("metrics").replaceChildren();
 $("extra").replaceChildren();
 metric("metrics","Groups",work.groups);
 metric("metrics","Host stops",work.events);
 metric("extra","Clocks per CPU",work.clocks);
 metric("extra","Host signals",work.signals);
 metric("extra","Executed steps",work.steps);
 metric("extra","Folded steps",work.folded);
 metric("extra","Replays",work.replays);
 metric("extra","Mode changes",work.switches);
 $("history").textContent=beat<end?"Viewing history. Editing here replaces the later timeline.":"Select a station to manage it. Changes are saved in this browser when available.";
 renderMap();
 playback();
 inspector();
}
function pause(){
 cancelAnimationFrame(frame);
 playing=false;
 playback();
 save();
}
function save(){
 if(!dirty)return;
 try{
  localStorage.setItem(saveKey,sim.dump());
  $("saved").textContent="Saved locally";
 }catch{$("saved").textContent="Export to save"}
 dirty=false;
 lastSave=performance.now();
}
function dialog(title,paras,ok,action){
 pause();
 $("title").textContent=title;
 const box=$("description");
 box.replaceChildren();
 for(const text of paras){
  const p=document.createElement("p");
  p.textContent=text;
  box.append(p);
 }
 $("cancel").style.display=action?"":"none";
 $("confirm").textContent=ok;
 $("confirm").onclick=()=>{$("dialog").close();if(action)action()};
 $("cancel").onclick=()=>$("dialog").close();
 if(!$("dialog").open)$("dialog").showModal();
}
function apply(task,motion=false){
 try{
  state=task();
  dirty=true;
  render();
  animate(motion?state.moves:[]);
  place(0);
  if(!playing||performance.now()-lastSave>=3000)save();
 }catch(e){
  dialog("Operation stopped",[e.message],"Close");
 }
}
function branch(task){
 pause();
 if(state.beat<state.end){
  dialog("Change the timeline?",["Editing beat "+number(state.beat)+" replaces later history through beat "+number(state.end)+". Cancel and export first to keep a copy."],"Replace future",()=>apply(task));
 }else apply(task);
}
function edit(data){
 const i=selected;
 branch(()=>sim.edit(i,data));
}
function choose(i,focus=false){
 selected=i;
 if(focus&&zoom>1)fit(xy[i][0],xy[i][1],zoom);
 inspector();
 renderMap();
}
for(let k=0;k<8;k++){
 const el=$("stop"+k);
 el.onclick=e=>{if(!moved||!e.detail)choose(k)};
 el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(k,true)}};
}
$("previous").onclick=()=>choose((selected+7)%8,true);
$("next").onclick=()=>choose((selected+1)%8,true);
$("add").onclick=()=>edit({delta:1});
$("remove").onclick=()=>edit({delta:-1});
$("hold").onclick=()=>edit({open:!state.stations[selected].open});
$("dwell").oninput=e=>{
 pause();
 const n=+e.target.value;
 range(e.target,n,12);
 $("duration").textContent=n+(n===1?" beat":" beats");
};
$("dwell").onchange=e=>{
 const n=+e.target.value;
 if(state.stations[selected].dwell===n)return;
 e.target.blur();
 lastOption=-1;
 inspector();
 edit({dwell:n});
};
$("visibility").onchange=e=>{
 const option=e.target.value;
 e.target.value=state.visibility;
 if(option!==state.visibility)branch(()=>sim.observe(option));
};
function go(t){
 pause();
 if(Number.isInteger(t)&&t>=0&&t<=state.end)apply(()=>sim.seek(t));
 $("beat").value=state.beat;
}
$("start").onclick=()=>go(0);
$("finish").onclick=()=>go(state.end);
$("seek").oninput=e=>go(+e.target.value);
$("beat").onfocus=e=>{pause();e.target.select()};
$("beat").onkeydown=e=>{
 if(e.key==="Enter")e.target.blur();
 else if(e.key==="Escape"){e.target.value=state.beat;e.target.blur()}
};
$("beat").onchange=e=>go(/^\d+$/.test(e.target.value)?Number(e.target.value):-1);
function play(){
 if(state.beat===limit)return;
 playing=true;
 origin=performance.now();
 apply(()=>sim.advance(1),true);
 if(playing)frame=requestAnimationFrame(tick);
}
$("play").onclick=()=>{if(playing)pause();else play()};
$("step").onclick=()=>{pause();apply(()=>sim.advance(1))};
for(const button of document.querySelectorAll("[data-speed]")){
 button.onclick=()=>{
  const now=performance.now(),progress=(now-origin)/(period/speed);
  speed=+button.dataset.speed;
  origin=now-progress*(period/speed);
  for(const b of document.querySelectorAll("[data-speed]"))b.setAttribute("aria-pressed",b===button);
 };
}
for(const button of document.querySelectorAll("[data-jump]")){
 button.onclick=()=>{
  pause();
  const n=Math.min(+button.dataset.jump,limit-state.beat);
  if(n>0)apply(()=>sim.advance(n));
 };
}
function tick(now){
 if(playing){
  const ms=period/speed;
  if(now-origin>=ms){
   origin+=(now-origin>ms*2)?now-origin:ms;
   apply(()=>sim.advance(1),true);
  }
  if(playing)place(Math.min(1,Math.max(0,(now-origin)/ms)));
 }
 if(playing)frame=requestAnimationFrame(tick);
}
$("export").onclick=()=>{
 pause();
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob([sim.dump()],{type:"application/json"}));
 a.download="cedar-basin-"+state.beat+".json";
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
$("import").onclick=()=>{pause();$("file").click()};
$("file").onchange=async e=>{
 const file=e.target.files[0];e.target.value="";
 if(!file)return;
 if(file.size>262144)return dialog("File too large",["Choose a Dispatch snapshot up to 256 KiB."],"Close");
 try{
  const text=await file.text();
  dialog("Load this snapshot?",["This will replace the current railway and its timeline. Cancel and export first to keep a copy."],"Load snapshot",()=>{
   try{
    const result=sim.load(text);
    apply(()=>result);
    fit(480,288,1);
    choose(1);
   }catch{dialog("Invalid snapshot",["The file could not be verified. The current railway is unchanged."],"Close")}
  });
 }catch{dialog("File unavailable",["Choose a readable Dispatch snapshot."],"Close")}
};
$("reset").onclick=()=>dialog("Reset Cedar Basin?",["The stations, trains and timeline will return to their initial state."],"Reset network",()=>{
 apply(()=>sim.reset());fit(480,288,1);choose(1);
});
$("help").onclick=()=>dialog("Running Cedar Basin",[
 "Keep freight moving around two loops. Select a numbered station on the map. The number is the queue after the last beat. The moving cars illustrate departures already counted at their destination.",
 "Hold outgoing trains, change the interval between departures or add trains up to a network total of fifteen. West Fork and East Fork can divert traffic across the river. Switch both to join the loops.",
 "Try gathering all eight trains at Harbor. Divert both junctions, hold departures at Harbor and advance a hundred beats. Open the station again to clear the queue.",
 "Each beat runs "+sim.clocksPerBeat+" guest clocks on each station CPU. Pause or step to inspect a beat. Jump forward to test long runs. Drag the timeline back to replay or edit history.",
 "Host events return control at selected departures. Several signals can share one stop. Seeking reconstructs states without reissuing events. Zoom in to pan the map.",
 "Dense execution advances all stations together. Sparse execution works on groups and can fold repeated states. Executed and folded steps count work across all eight CPUs. Executed steps include replays.",
 "Up to ten million beats and 4,096 edits per timeline. Export saves a replayable JSON file. Loading and reset replace local history."
],"Got it");
window.addEventListener("pagehide",save);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
let first=true,corrupt=false;
try{
 const old=localStorage.getItem(saveKey);
 if(old){
  first=false;
  try{state=sim.load(old);$("saved").textContent="Saved locally"}
  catch{corrupt=true}
 }
}catch{$("saved").textContent="Export to save"}
render();
if(corrupt)dialog("Saved session unavailable",["The last session could not be verified. Load an exported snapshot or start a fresh session."],"Close");
if(first&&!matchMedia("(prefers-reduced-motion: reduce)").matches)play();
})();
