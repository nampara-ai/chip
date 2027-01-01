"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {createRequire}=require("node:module");
const {compileFunction}=require("node:vm");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {ordered,compare}=require("../tests/oracle.js");
const Foundry=require("../../foundry/web/factory.js");
const {costs}=require("../web/costs.js");
const manifest=readFileSync(join(__dirname,"../FROZEN.sha256"),"utf8").trim().split("\n");
const cost=costs();
const results=[];
function variant(kind,from,to){
  const name="web/"+kind+".js",file=join(__dirname,"..",name);
  const source=readFileSync(file,"utf8");
  assert(manifest.includes(createHash("sha256").update(source).digest("hex")+"  "+name));
  assert.equal(source.split(from).length,2,from);
  const copy={exports:{}};
  compileFunction(source.replace(from,to),["require","module"])(createRequire(file),copy);
  return copy.exports[kind];
}
function probe(d,b,feeds,duration,event=null,mode=null){
  const timer=(period,next)=>({period,phase:period-next});
  const rom=Foundry.create([{...timer(d,b),lanes:feeds.map(([p,a,q,capacity])=>({...timer(p,a),capacity}))}]);
  const initial=rom.initial(),dt=BigInt(duration);
  initial.cells[0].q=feeds.map(l=>l[2]);
  if(mode==="solo")initial.cells[0].enabled[1]=false;
  if(mode==="bulk")initial.cells[0].packing=false;
  const watch=event?{cell:0,event}:null;
  const expected=ordered(rom.config,initial,dt,watch);
  compare(rom.direct(initial,dt,watch),expected);
  function run(fn){
    const state=structuredClone(initial);
    const work=fn(rom.config[0],state.cells[0],state.t,dt,event,cost);
    if(work===null){assert.deepEqual(state,initial);return null}
    state.t=work.t;
    const hit=work.lanes?{...watch,t:work.t,lanes:work.lanes}:null;
    return {state,hit,work};
  }
  return {expected,run};
}
function check(kind,name,schedule,from,to,metric,declined=false){
  const {expected,run}=schedule;
  const control=run(require("../web/"+kind+".js")[kind]);
  if(declined)assert.equal(control,null,name);
  else compare(control,expected);
  const mutant=run(variant(kind,from,to));
  assert(mutant,name);
  const number=result=>metric==="time"?result.state.t:
    metric==="ship0"?result.state.cells[0].shipped[0]:result.work[metric];
  const correct=number(expected),wrong=number(mutant);
  assert.equal(typeof correct,"bigint");
  assert.equal(typeof wrong,"bigint");
  assert.notEqual(wrong,correct,name);
  results.push({kind,name,metric,declined,correct:String(correct),wrong:String(wrong)});
}
const equal=[[4,1,2,2],[4,3,1,3]];
const sparse=[[11,4,0,1],[13,11,0,2]];
check("rotate","availability at tie",probe(2,1,[[4,1,0,2],equal[1]],1),
  "(q-early)*p+first-a-1n","(q-early)*p+first-a","ship0",true);
check("rotate","first blocked feed",probe(2,1,[equal[0],[5,2,2,2]],3),
  "if(early&&offset<a)sums-=change;","","clocks");
check("rotate","saturated refill",probe(2,1,[[3,2,2,2],equal[1]],9),
  "sums+=low*change;","","clocks");
check("rotate","coincident summaries",probe(2,1,equal,8),
  "sums-=overlap.value;","","clocks");
check("rotate","permanent tie",probe(2,1,equal,12,"full"),
  "if(k%p===0n)continue;","","time");
check("sparse","pending conflict",probe(4,4,[[11,10,1,1],[12,2,0,2]],4),
  "l.next<b||","","calls",true);
check("sparse","neighboring arrivals",probe(4,4,[[11,7,0,1],[13,4,0,1]],8),
  "bound(d-1n)","bound(d-2n)","calls",true);
check("sparse","service phase",probe(4,2,[[8,2,0,1],[8,4,0,1]],6),
  "l.next+d-b","l.next+d","calls",true);
check("sparse","release order",probe(4,4,sparse,8,"shipped"),
  "rank(x+1n,b,d)","rank(x,b,d)","time");
check("sparse","strict service cutoff",probe(4,4,sparse,4),
  "rank(b+(services-1n)*d,a,p)","rank(b+(services-1n)*d+1n,a,p)","ship0");
check("sparse","summary reuse",probe(4,4,sparse,4),
  "services-shipped+arrivals-ties","services-shipped+arrivals","clocks");
const solo=probe(3,2,[[2,2,0,3],[7,1,0,2]],8,null,"solo");
check("solo","initial service before arrival",solo,
  "fast&&!q&&a>=b","fast&&!q&&a>b","ship0");
check("solo","idle coincidence",solo,
  "ties-(a===b?idle:0n)","ties","calls");
const bulk=probe(2,1,[[1,1,14,17],[3,1,0,1]],9,null,"bulk");
check("bulk","carry sign",bulk,
  "-carry*BigInt(cost.flux)","+carry*BigInt(cost.flux)","clocks");
check("bulk","saturated ties",bulk,
  "-(ties-early)","","clocks");
check("bulk","digit threshold",bulk,
  "(radix-BigInt(j))*scale","(radix-BigInt(j)+1n)*scale","clocks");
console.log(JSON.stringify({killed:results.length,results}));
