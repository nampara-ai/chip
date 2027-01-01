"use strict";
const {rotate}=require("../web/rotate.js");
const {costs}=require("../web/costs.js");
const {ordered,compare}=require("./oracle.js");
const Host=require("../../chronicle/app/factory.js");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
function campaign(seed,n){
  const cost=costs(),totals={seed,n,accepted:0,declined:0,queries:0,hits:0,ties:0,slow:0};
  for(let j=0;j<n;j++){
    const hash=createHash("sha256").update(seed+":"+j).digest();
    let u=0;
    const r=m=>hash[u++%32]%m;
    const clock=period=>({period,phase:r(period)});
    const d=1+r(13),m=2+r(6),k=d*m;
    const lanes=Array.from({length:m},()=>{
      const capacity=[1,2,16,17,255,256,65535][r(7)];
      return {...clock(1+r(k+(j%3===0?8:0))),capacity};
    });
    const c={...clock(d),lanes},spec=[c];
    const start=Host.create(spec).initial();
    start.t=BigInt(r(107));
    const x=start.cells[0];
    x.turn=r(m);x.bus=r(16);
    x.q=lanes.map(l=>[l.capacity,l.capacity-1,1,0,r(l.capacity+1)][r(5)]);
    const dt=BigInt(1+r(215));
    for(const event of [null,"blocked","full","shipped"]){
      const state=structuredClone(start);
      const out=rotate(c,state.cells[0],start.t,start.t+dt,event,cost);
      if(!out){
        assert.equal(event,null);
        totals.declined++;
        break;
      }
      if(!event){
        totals.accepted++;
        if(lanes.some(l=>l.period>k))totals.slow++;
      }
      state.t=out.t;
      const hit=out.lanes?{t:out.t,lanes:out.lanes,event,cell:0}:null;
      const expected=ordered(spec,start,dt,event?{cell:0,event}:null);
      try{compare({state,hit,work:out},expected)}
      catch(e){
        console.error({seed,j,c:JSON.stringify(c),start:x,dt,event,out});
        throw e;
      }
      totals.queries++;
      if(hit)totals.hits++;
      if(hit?.lanes.length>1)totals.ties++;
    }
  }
  return totals;
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2]??"phase",Number(process.argv[3]??1500))));
module.exports={campaign};
