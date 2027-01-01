"use strict";

function repeat(n,title,description,make){
  if(!Number.isSafeInteger(n)||n<1||n>128)throw RangeError("Subsystem count must be between 1 and 128");
  const nodes=[],wires=[],labels=[],details=[];
  for(let i=0;i<n;i++){
    const base=nodes.length;
    const node=(label,spec,detail)=>{
      labels.push(n===1?label:label+" "+(i+1));
      nodes.push(spec);
      details.push(detail);
    };
    const wire=(from,event,to,action)=>wires.push({from:base+from,event,to:base+to,action});
    make(node,wire,i);
  }
  return {title,description,spec:{nodes,wires},labels,details};
}

const lane=(period,capacity,phase)=>({period,capacity,phase:phase%period});
const cell=(period,lanes)=>({kind:"cell",config:{period,lanes}});
const machine=rows=>({kind:"machine",width:rows[0].matrix.length,rows});
const row=(delay,next,emit,matrix)=>({delay,next,emit,matrix});
const feed=(lane,value)=>({op:"feed",lane,value});
const deliver=lane=>({op:"deliver",lane});
const inc=digit=>({op:"add",digit,value:1});
const jump=value=>({op:"goto",value});

function factory(n=1){
  return repeat(n,"Assembly line","Follow components through two workshops to the dock. A blocked delivery station slows local intake until the governor releases it.",(node,wire,i)=>{
    node("Cutting",cell(9,[lane(12,5,i),lane(22,6,i+2)]),{
      lanes:["Sheet","Rod"],note:"Each completed cut enters the assembly queue."});
    node("Assembly",cell(12,[lane(71,5,i+4),lane(47,4,i)]),{
      lanes:["Parts","Rework"],note:"Parts include incoming cuts and local orders. Each finished unit goes to dispatch."});
    node("Dispatch",cell(13,[lane(89,6,i+6)]),{
      lanes:["Dock"],note:"The dock ships assembled units and occasional local orders. Fail this station to build a backlog."});
    const sample=()=>[[0,0,0],[1,0,0]];
    node("Governor",machine([row(64,0,true,sample()),row(35,0,true,sample())]),{
      phases:["Normal","Hold"],digits:["Shipped","Previous"],note:"A rejection at assembly or dispatch restarts the hold timer. Every pulse samples shipments and restores both managed feeds."});
    wire(0,"shipped",1,deliver(0));
    wire(1,"shipped",2,deliver(0));
    wire(2,"shipped",3,inc(0));
    wire(1,"blocked",0,feed(0,false));
    wire(1,"blocked",3,jump(1));
    wire(2,"blocked",1,feed(1,false));
    wire(2,"blocked",3,jump(1));
    wire(3,"pulse",0,feed(0,true));
    wire(3,"pulse",1,feed(1,true));
  });
}

function grid(n=1){
  return repeat(n,"Demand response","Watch a shared feeder handle two demand cycles. When the feeder rejects a scheduled request, the controller sheds industrial load.",(node,wire,i)=>{
    const count=()=>[[1,1]];
    node("Homes",machine([row(11+i%3,1,true,count()),row(11,2,true,count()),row(18,3,true,count()),row(23,0,true,count())]),{
      phases:["Morning","Peak","Evening","Night"],digits:["Requests"],note:"Each phase ends with one residential request. Choose a phase to shift demand."});
    node("Industry",machine([row(13,0,true,count()),row(92,0,false,[[1,0]])]),{
      phases:["Running","Shed"],digits:["Requests"],note:"Each trip starts a 92-tick pause. The plant resumes automatically. Select Running to restore it immediately."});
    node("Feeder",cell(8,[lane(61,5,i),lane(87,6,i+2)]),{
      lanes:["Domestic","Industrial"],note:"Serve one request every eight ticks. Each lane also admits scheduled base load through its gate. Fail this feeder to test recovery."});
    node("Meter",machine([row(120,0,true,[[0,0,0,0,0],[0,0,0,0,0],[1,0,0,0,0],[0,1,0,0,0]])]),{
      phases:["Sampling"],digits:["Served","Trips","Prior served","Prior trips"],note:"Every 120 ticks the meter stores both readings, clears the current interval and restores the industrial base load."});
    wire(0,"pulse",2,deliver(0));
    wire(1,"pulse",2,deliver(1));
    wire(2,"shipped",3,inc(0));
    wire(2,"blocked",1,jump(1));
    wire(2,"blocked",2,feed(1,false));
    wire(2,"blocked",3,inc(1));
    wire(3,"pulse",2,feed(1,true));
  });
}

module.exports={factory,grid};
