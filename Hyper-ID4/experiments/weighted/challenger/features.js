"use strict";
function bits(m){
  let n=0;
  for(;m;m&=m-1)n++;
  return n;
}
function features(devices,wires){
  let live=0,stores=0,branches=0,jumps=0,arithmetic=0,external=0,publications=0,obs=0;
  for(const d of devices){
    let read=0,write=0,ops=0,b=0,j=0,a=0;
    for(const byte of d.rom){
      const op=byte>>>4;
      if(!op)continue;
      ops++;
      if(op===11)read|=1<<(byte&15);
      if(op===12)write|=1<<(byte&15);
      if(op===13||op===14)b++;
      if(op===15)j++;
      if(op<9)a++;
    }
    const k=Math.max(1,ops);
    branches+=b/k;
    jumps+=j/k;
    arithmetic+=a/k;
    stores+=bits(write);
    live+=bits(read&write);
    if(d.publish)publications++;
    obs+=d.watches.length;
  }
  for(const w of wires)if(w.source!==w.target)external++;
  const n=devices.length;
  return [n,wires.length/n,external/n,publications/n,obs/n,live/n,stores/n,branches/n,jumps/n,arithmetic/n];
}
module.exports={features};
