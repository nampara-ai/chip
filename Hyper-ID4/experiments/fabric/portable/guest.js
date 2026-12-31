"use strict";
const timerError="The timer could not compute this session. Check each stage and reload.";
class Processor {
  constructor(image) {
    this.rom=image;
    this.r=new Uint8Array(4);
    this.ram=new Uint8Array(16);
    this.pc=0;
    this.flags=0;
  }
  step() {
    const ins=this.rom[this.pc], op=ins>>4, x=ins&15;
    let d=x>>2;
    const a=this.r[d], b=this.r[x&3];
    let v, f=this.flags, jump=1;
    switch(op) {
      case 1:
      case 2:{
        const z=op===2?b^15:b;
        v=a+z+Number(op===2);
        f=(~(a^z)&(a^v)&8)|((v>>3)&2);
        break;
      }
      case 3:v=a&b;break;
      case 4:v=a|b;break;
      case 5:v=a^b;break;
      case 6:v=15^a;break;
      case 7:v=a<<1;f=(f&8)|((a>>2)&2);break;
      case 8:v=a>>1;f=(f&8)|((a&1)<<1);break;
      case 9:this.r[0]=x;break;
      case 10:this.r[d]=b;break;
      case 11:v=this.ram[x];d=0;break;
      case 12:this.ram[x]=this.r[0];break;
      case 13:
      case 14:
      case 15:
        if(op===15 || (f&(op===13?1:2)))jump=x<8?x:x-16;
        break;
    }
    if(v!==undefined) {
      v&=15;
      this.r[d]=v;
      this.flags=(f&10)|((v&8)>>1)|Number(!v);
    }
    this.pc=(this.pc+jump)&255;
    return ins;
  }
}
function makeSchedule({durations,rounds,cue}) {
  const count=durations.length, rate=24, events=[];
  const edge=new Processor(timerRom), pulse=new Processor(timerRom);
  const reload=(cpu,value)=>{
    for(let i=0;i<4;i++)cpu.ram[i]=(value>>>(4*i))&15;
  };
  const alarm=(op,cpu)=>op===0xc3 && !(cpu.ram[0]|cpu.ram[1]|cpu.ram[2]|cpu.ram[3]);
  let index=0, lap=1, routed=0;
  edge.r[1]=pulse.r[1]=1;
  edge.r[3]=edge.ram[6]=16-count;
  pulse.ram[4]=15;
  reload(edge,durations[0]);
  reload(pulse,cue);
  for(let clock=1;clock<=86400*rate;clock++) {
    const stage=alarm(edge.step(),edge), signal=alarm(pulse.step(),pulse)&&cue!==0;
    if(!stage&&!signal)continue;
    let next=index;
    if(stage) {
      routed++;
      pulse.ram[4]=edge.ram[4];
      next=pulse.ram[4];
      if(next>=count)throw Error("invalid stage");
      if(!next&&lap===rounds)next=15;
    }
    events.push([clock,index,lap,Number(stage),Number(signal),next]);
    if(next===15)return {events,rate,routed,details:"Offline interpreter. "+(clock*2).toLocaleString()+" individual instructions executed."};
    if(signal)reload(pulse,cue);
    if(stage) {
      if(!next)lap++;
      index=next;
      reload(edge,durations[index]);
      edge.ram[6]=16-count+index;
    }
  }
  throw Error("deadline");
}
