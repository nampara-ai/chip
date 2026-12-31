"use strict";
const assert=require("node:assert/strict");
const {compile}=require("./engine.js");
const {estimate}=require("./model.js");
const data=require("../web/prices.js");
const {same}=require("../../weighted/tests/deep.js");
const {grid,example}=require("../train/fit.js");
let endpoints=0,events=0,merges=0;
const lower=Math.min(...data.map(r=>r[2]));
for(const [x,price,marginal,roundPrice] of data)assert.deepEqual(estimate(x),{price,marginal,roundPrice});
for(const args of grid()){
  const {devices,wires,start}=example(...args),s=[start];
  const d=compile(devices,wires,"dense");
  const a=compile(devices,wires,"auto"),h=compile(devices,wires,"auto",{uses:16});
  const {price,marginal}=compile(devices,wires).run(s,lower+1).work.selection;
  assert(price>0&&marginal>=lower);
  const n=Math.floor(price/4)+marginal,requests=Math.ceil(price/(n-marginal));
  const want=d.run(s,n);
  for(let j=1;j<=requests+1;j++){
    const q=a.run(s,n);
    same(q,want);
    assert.equal(q.work.selection.decision==="dense",j<requests);
    endpoints++;
  }
  same(h.run(s,marginal+1),d.run(s,marginal+1));
  const r=h.run(s,n);
  same(r,want);
  assert.equal(r.work.selection.decision,"dense");
  assert.equal(r.work.selection.repeat,1);
  for(const m of [0,1,21,513]){
    same(h.measure(s,m),d.measure(s,m));
    endpoints++;
  }
  const old=require("../web/context.js").compile(devices,wires,"compiled");
  for(const kind of ["runBig","measureBig"]){
    same(a[kind](s,10n**100n),old[kind](s,10n**100n));
    merges++;
  }
  devices[0].publish=1n;
  const stop=compile(devices,wires).run(s,2**48);
  assert.equal(stop.work.selection.reason,"preview");
  same(stop,compile(devices,wires,"dense").run(s,256));
  events++;
}
console.log(JSON.stringify({prices:data.length,endpoints,merges,events}));
