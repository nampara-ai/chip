"use strict";
function drawPlant(element,cell){
  const colors=["#ffc475","#72c9ff","#ceafff"];
  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join("");
  const points=[85,215,345];
  const branch=i=>`M568 ${points[i]} H595 Q616 ${points[i]} 638 ${points[i]+Math.sign(1-i)*37} L680 215 H744`;
  const labels=["A","B","C"];
  const paths=repeat(3,i=>`<path d="${branch(i)}" />`);
  const conveyor=repeat(3,i=>`
    <g transform="translate(0 ${points[i]})">
      <rect x="164" y="-29" width="426" height="61" rx="10" fill="#080f14"/>
      <rect x="164" y="-30" width="426" height="55" rx="8" fill="url(#steel)" stroke="#526169"/>
      <rect x="164" y="-24" width="425" height="45" rx="6" fill="url(#rollers)" stroke="#10181c"/>
      <path d="M202 -2H577" fill="none" stroke="#718089" stroke-width="1.5" stroke-dasharray="5 8" id="belt${i}"/>
      <g stroke="#d6e3e8" stroke-width="1.8" opacity=".62" fill="none"><path d="M218 -8l6 6-6 6m10-12 6 6-6 6"/></g>
      <g fill="none" stroke="#7d919a" stroke-width="1.6" opacity=".44">${repeat(cell.lanes[i].capacity,j=>`<rect x="${545-j*45}" y="-22" width="39" height="40" rx="5"/>`)}</g>
      <g style="color:${colors[i]}">
        ${repeat(cell.lanes[i].capacity,j=>`<use id="box${i}-${j}" href="#parcel" x="${548-j*45}" y="-20"/>`)}
        <use id="cargo${i}" href="#parcel" x="0" y="-20" opacity=".42"/>
      </g>
      <rect x="52" y="-38" width="147" height="86" rx="10" fill="#080e12"/>
      <rect x="45" y="-46" width="152" height="82" rx="10" fill="url(#lid)" stroke="#83949b" stroke-width="1.2"/>
      <path d="M59 -42H184" stroke="#b2bdc1" opacity=".35"/>
      <rect x="57" y="-34" width="53" height="58" rx="5" fill="#172329" stroke="#172125"/>
      <text x="83" y="6" text-anchor="middle" fill="${colors[i]}" font-size="32" font-weight="750">${labels[i]}</text>
      <g fill="#101b21">${repeat(5,j=>`<rect x="123" y="${-10+j*7}" width="37" height="4" rx="2"/>`)}</g>
      <rect x="124" y="-30" width="32" height="8" rx="3" id="light${i}"/>
      <rect x="172" y="-35" width="14" height="60" fill="url(#hazard)" rx="3"/>
      <g fill="#becbd2" opacity=".6">${repeat(4,j=>`<circle cx="${j%2?190:52}" cy="${j<2?-39:29}" r="1.8"/>`)}</g>
      <text x="220" y="-42" font-size="15" fill="#acbac1" letter-spacing="2" font-weight="600">BUFFER ${labels[i]}</text>
      <text id="qty${i}" x="584" y="-42" font-size="17" fill="${colors[i]}" font-weight="700" text-anchor="end"/>
      <rect id="busy${i}" x="566" y="34" width="17" height="5" rx="2"/>
      <g fill="${colors[i]}">${repeat(cell.lanes[i].capacity,j=>`<rect id="meter${i}-${j}" x="${226+j*22}" y="34" width="17" height="5" rx="2"/>`)}</g>
    </g>`);
  element.innerHTML=`<svg viewBox="0 0 1000 430" role="img" aria-label="Three pulsed feed conveyors, finite buffers, one shared packer and dispatch belt. Gate and queue states are listed in the operator panel.">
    <defs>
      <pattern id="grid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="#27343b" stroke-opacity=".65"/><circle cx="0" cy="0" r="1.9" fill="#455660"/></pattern>
      <pattern id="rollers" width="11" height="11" patternUnits="userSpaceOnUse"><rect width="11" height="11" fill="#111b20"/><rect width="8.8" height="11" fill="#25333a"/><rect width="2" height="11" x="1" fill="#35434a"/></pattern>
      <pattern id="hazard" width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="15" height="15" fill="#182327"/><rect width="7" height="15" fill="#ffc371"/></pattern>
      <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#606e74"/><stop offset=".23" stop-color="#27343a"/><stop offset="1" stop-color="#303f44"/></linearGradient>
      <linearGradient id="lid" x2=".6" y2="1"><stop stop-color="#60737c"/><stop offset=".52" stop-color="#3d4d55"/><stop offset="1" stop-color="#2e4048"/></linearGradient>
      <radialGradient id="disc"><stop stop-color="#243038"/><stop offset=".92" stop-color="#3b4d58"/><stop offset="1" stop-color="#526773"/></radialGradient>
      <g id="parcel">
        <rect x="2" y="4" width="33" height="36" rx="4" fill="#071013"/>
        <rect width="33" height="36" rx="4" fill="currentColor"/>
        <rect x="1.5" y="1.5" width="30" height="33" rx="3" fill="none" stroke="#fff" stroke-opacity=".32"/>
        <path d="M12 0h9v36h-9z" fill="#24353d" opacity=".21"/>
        <path d="M0 18h33" stroke="#26323a" opacity=".33"/>
        <rect x="4" y="4" width="11" height="7" rx="1" fill="#fff" opacity=".74"/>
        <path d="M6 7h7m-7 2h5" stroke="#536270" stroke-width=".9"/>
      </g>
    </defs>
    <rect width="1000" height="430" fill="#10191e"/><rect width="1000" height="430" fill="url(#grid)"/>
    <g stroke="#44555e" stroke-width="2" fill="none"><path d="M14 34V14H34M966 14h20v20M14 396v20h20m932 0h20v-20"/></g>
    <g fill="none" stroke-linejoin="round">
      <g stroke="#070e11" stroke-width="54">${paths}</g>
      <g stroke="#43545e" stroke-width="49">${paths}</g>
      <g stroke="#202d33" stroke-width="43">${paths}</g>
      <g stroke="#43515a" stroke-width="33" stroke-dasharray="2 8">${paths}</g>
      ${repeat(3,i=>`<path id="route${i}" d="${branch(i)}" stroke="${colors[i]}" stroke-width="3" stroke-dasharray="7 10"/>`)}
    </g>
    ${conveyor}
    <g transform="translate(759 215)">
      <rect x="50" y="-28" width="153" height="63" rx="9" fill="#090f13" />
      <rect x="50" y="-31" width="155" height="61" rx="9" fill="url(#steel)" stroke="#6a8087"/>
      <rect x="50" y="-25" width="153" height="50" rx="6" fill="url(#rollers)" />
      <path d="M177-8l8 8-8 8m10-16 8 8-8 8" stroke="#aac2c9" fill="none" stroke-width="2"/>
      <path id="outbound" fill="none" d="M0 -10L10 0 0 10 M10 -10L20 0 10 10" stroke="#75ebc9" stroke-width="4"/>
      <rect x="-58" y="-88" width="161" height="201" rx="15" fill="#080e12"/>
      <rect x="-65" y="-98" width="165" height="200" rx="13" fill="url(#lid)" stroke="#728892" stroke-width="2"/>
      <rect x="-54" y="-87" width="142" height="18" rx="3" fill="url(#hazard)"/>
      <rect x="-54" y="71" width="142" height="17" rx="3" fill="url(#hazard)"/>
      <circle cx="17" r="65" fill="#17242b" stroke="#697e87"/>
      <circle cx="17" r="54" fill="url(#disc)" stroke="#30404a" stroke-width="4"/>
      <g id="rotor">
        <path d="M-27 0H60M17 -44V44" stroke="#8899a0" stroke-width="12"/>
        <circle cx="17" r="31" stroke="#152026" stroke-width="3" fill="url(#lid)"/>
        <circle cx="17" r="19" fill="#142127"/>
        <path d="M13 8L27 0 13-8z" id="rotorLamp"/>
      </g>
      <text x="17" y="-140" text-anchor="middle" font-size="16" fill="#acbac1" letter-spacing="2" font-weight="600">PACKER</text>
      <text x="17" y="151" text-anchor="middle" font-size="17" fill="#7ce4c1" font-weight="700" id="packerState"></text>
      <path d="M17 -127v20M17 118v16" stroke="#788a90" stroke-dasharray="3 3"/>
      <text x="160" y="-47" text-anchor="middle" font-size="14" fill="#acbac1" letter-spacing="1.5" font-weight="600">OUT</text>
    </g>
  </svg>`;
  const $=id=>element.querySelector("#"+id);
  return function render({cells,t}){
    const s=cells[0],clock=x=>Number((t+BigInt(x.phase))%BigInt(x.period))/x.period;
    cell.lanes.forEach((l,i)=>{
      const q=s.q[i],full=q===l.capacity;
      $("qty"+i).textContent=q+" / "+l.capacity+(full?"  FULL":"");
      $("light"+i).setAttribute("fill",s.enabled[i]?"#68ebc0":"#17242b");
      $("busy"+i).setAttribute("fill",full?"#ff9765":"#45575e");
      $("route"+i).style.opacity=s.turn===i&&s.packing?"1":"0.16";
      $("route"+i).setAttribute("stroke-dashoffset",String(-clock(cell)*34));
      $("belt"+i).setAttribute("stroke-dashoffset",String(-clock(l)*52));
      for(let j=0;j<l.capacity;j++){
        $("box"+i+"-"+j).style.display=j<q?"":"none";
        $("meter"+i+"-"+j).style.opacity=j<q?"1":"0.15";
      }
      const parcel=$("cargo"+i);
      parcel.style.display=s.enabled[i]&&!full?"":"none";
      parcel.setAttribute("x",String(200+clock(l)*(348-q*45)));
    });
    $("rotor").setAttribute("transform","rotate("+(s.packing?clock(cell)*360:0)+" 17 0)");
    $("rotorLamp").setAttribute("fill",s.packing?"#68ebc0":"#adbbc2");
    $("packerState").textContent=s.packing?"ONLINE":"HELD";
    $("packerState").setAttribute("fill",s.packing?"#68ebc0":"#adbbc2");
    $("outbound").style.display=s.packing&&s.q.some(Boolean)?"":"none";
    $("outbound").setAttribute("transform","translate("+(80+clock(cell)*80)+" 0)");
  };
}
