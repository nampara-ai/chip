"use strict";
const assert=require("node:assert/strict");
const {solo}=require("../web/solo.js");
const {costs}=require("../web/costs.js");
const {sample,project,scheduler}=require("./bulk.js");
const F=require("../../foundry/web/factory.js");

function exhaustive(){
  const c=costs();
  let checks=0;
  for(let p=1;p<=6;p++)for(let d=1;d<=6;d++)
    for(let a=1;a<=p;a++)for(let b=1;b<=d;b++)
      for(const capacity of [1,2,3,4,15])for(let x=0;x<=capacity;x++){
        const spec={period:d,phase:d-b,lanes:[{period:p,phase:p-a,capacity}]};
        const initial=()=>({turn:0,bus:1,idle:0n,blocked:[0n],shipped:[0n],q:[x],enabled:[true],packing:true});
        const model=initial();
        let calls=0,clocks=0;
        const hits=new Set();
        function compare(event,t){
          const out=initial();
          const r=solo(spec,out,0n,BigInt(event?128:t),event,c);
          assert.deepEqual(out,model);
          assert.equal(r.clocks,BigInt(clocks));
          assert.equal(r.calls,BigInt(calls));
          assert.equal(r.t,BigInt(t));
          assert.deepEqual(r.lanes,event&&hits.has(event)?[0]:null);
          checks++;
        }
        function hit(event,yes,t){
          if(!hits.has(event)&&(yes||t===128)){
            if(yes)hits.add(event);
            compare(event,t);
          }
        }
        for(let t=1;t<=128;t++){
          const feed=(t-a)%p===0,serve=(t-b)%d===0;
          const q=model.q[0];
          const ship=serve&&q>0,block=feed&&q===capacity&&!ship;
          const next=model.q[0]=q-Number(ship)+Number(feed&&!block);
          const full=q<capacity&&next===capacity;
          if(feed||serve){calls++;clocks+=c.summary[capacity][q]}
          if(serve){
            model.bus^=8;
            calls+=2;
            clocks+=c.signal+c.dispatch+Number(ship)*c.selected;
            if(ship)model.shipped[0]++;
            else model.idle++;
          }
          if(feed){
            model.bus=(model.bus+1)&15;
            calls+=4;
            clocks+=c.signal+c.admit+c.edge+c.summary[capacity][next];
            if(block)model.blocked[0]++;
          }
          if(feed||ship){calls++;clocks+=c.adjust}
          if(t===1||t===19||t===128)compare(null,t);
          hit("blocked",block,t);hit("shipped",ship,t);hit("full",full,t);
        }
      }
  return checks;
}
function pressure(){
  const horizons=[(1n<<4096n)-1n,(1n<<128n)+73n];
  let checks=0;
  for(const [p,d] of [[999999938,999999937],[999999937,999999938],[1000000000,1000000000]]){
    const f=F.create([{period:d,phase:0,lanes:[{period:p,phase:0,capacity:65535}]}]);
    const s=f.initial();
    s.cells[0].q[0]=23456;
    const c=f.config[0],initial=BigInt(s.cells[0].q[0]),capacity=BigInt(c.lanes[0].capacity);
    for(const t of horizons){
      const y=project(solo,c,s,t);
      scheduler(solo,c,s,t,null,y);
      const pulses=t/BigInt(p),services=t/BigInt(d),ties=t/(BigInt(p)*(p===d?1n:BigInt(d)));
      const shipped=p===d?services:p<d?services:pulses+initial-(pulses*BigInt(p)>=services*BigInt(d)?1n:0n);
      const blocked=p<d?initial+pulses-shipped-(pulses*BigInt(p)>=services*BigInt(d)?capacity:capacity-1n):0n;
      assert.equal(y.state.cells[0].shipped[0],shipped);
      assert.equal(y.state.cells[0].blocked[0],blocked);
      assert.equal(y.state.cells[0].idle,services-shipped);
      const both=p<=d?ties:initial-1n;
      const calls=6n*services+15n*pulses+4n*(shipped-both-ties);
      assert.equal(y.calls,calls);
      const split=t/3n;
      const x=project(solo,c,s,split),z=project(solo,c,x.state,t-split);
      assert.deepEqual(z.state,y.state);
      assert.equal(x.clocks+z.clocks,y.clocks);
      assert.equal(x.calls+z.calls,y.calls);
      checks++;
    }
  }
  const p=F.create([{period:1,lanes:[{period:2,capacity:3},{period:4,capacity:7}]}]);
  const x=p.initial();
  assert.throws(()=>project(solo,p.config[0],x,35n),RangeError);
  x.cells[0].enabled[0]=false;
  x.cells[0].q[0]=1;
  assert.throws(()=>project(solo,p.config[0],x,35n),RangeError);
  return checks;
}
function campaign(seed="dev",n=32){
  return sample(solo,seed,n);
}
module.exports={campaign};
if(require.main===module)console.log(JSON.stringify({
  comparisons:exhaustive(),huge:pressure(),
  campaign:campaign(process.argv[2],process.argv[3]===undefined?undefined:Number(process.argv[3]))
}));
