"use strict";
const {time}=require("../../mosaic/web/state.js");
function index(matrix){
  const w=matrix.length;
  if(!w)return 0;
  const rows=new Uint16Array(w);
  let nonzero=0;
  for(let i=0;i<w;i++){
    let v=0;
    for(let j=0;j<w;j++)v|=(matrix[i][j]&1)<<j;
    rows[i]=v;
    nonzero|=v;
  }
  if(!nonzero)return 1;
  let x=rows.slice(),y=new Uint16Array(w);
  for(let d=2;d<=w;d++){
    nonzero=0;
    for(let i=0;i<w;i++){
      let v=0;
      for(let m=rows[i];m;m&=m-1)v^=x[31-Math.clz32(m&-m)];
      y[i]=v;
      nonzero|=v;
    }
    if(!nonzero)return d;
    const temp=x;x=y;y=temp;
  }
  return -1;
}
function forget(p,sparse=require("../../invariant/web/sparse.js").sparse){
  const {nodes,wires}=p.program;
  if(wires.some(w=>w.action.op!=="add"&&w.action.op!=="xor"))return null;
  let horizon=1;
  const rows=[];
  for(const node of nodes){
    if(node.kind!=="machine"||node.rows.length!==1)return null;
    const r=node.rows[0],d=index(r.matrix);
    if(d<0)return null;
    horizon=Math.max(horizon,4*d*r.delay);
    if(horizon>1000000000)return null;
    rows.push(r);
  }
  const ports=new Uint32Array(nodes.length),due=new Float64Array(nodes.length);
  let total=0,scans=0;
  for(const w of wires){
    const r=rows[w.from];
    if(!r.emit)continue;
    const stride=Math.min(r.delay*w.every,1000000001);
    const n=1+Math.floor((horizon-1)/stride);
    if((total+=n)>32768)return null;
    due[w.to]+=n;
    ports[w.to]++;
  }
  for(let i=0;i<nodes.length;i++)scans+=ports[i]*(due[i]+1);
  if(scans>1048576)return null;
  const run=sparse(p),tail=BigInt(horizon);
  function advance(s,t,watch){
    time(t);
    if(t>tail){
      const shifted=p.native(s,0n,watch).state;
      time(shifted.t+t);
      if(watch!=null){
        const i=watch.node,at=BigInt(rows[i].delay-shifted.parts[i].age);
        if(rows[i].emit&&at<t)t=at;
      }
      if(t>tail){
        const prefix=t-tail;
        shifted.t+=prefix;
        for(let i=0;i<nodes.length;i++){
          const a=shifted.parts[i],delay=BigInt(rows[i].delay);
          const span=prefix+BigInt(a.age),n=span/delay;
          a.age=Number(span%delay);
          a.rounds+=n;
          if(rows[i].emit)a.pulses+=n;
        }
        for(let j=0;j<wires.length;j++){
          const {from,every,phase}=wires[j],d=BigInt(every),h=BigInt(phase);
          shifted.counts[j]+=(shifted.parts[from].pulses+h)/d-(s.parts[from].pulses+h)/d;
        }
        s=shifted;
        t=tail;
      }
    }
    const answer=run(s,t,watch);
    answer.work.route="clockwork";
    return answer;
  }
  return Object.freeze({advance,tail});
}
module.exports={forget};
