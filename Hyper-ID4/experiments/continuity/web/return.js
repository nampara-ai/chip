"use strict";
const PrismReturn=(()=>{
  const modules=typeof module!=="undefined";
  const {reject}=modules?require("../../confluence/web/stages.js"):Stages;
  const {create}=modules?require("./diagram.js"):PrismDiagram;
  function trace(board,entry,upper){
    const d=create();
    const {apply,choose,leaf,plus,bit,and,not,or,digit}=d;
    const {bytes,mask,wires}=board;
    const branch=(pc,x)=>(pc+(x^8)-8)&255,atEntry=pc=>!((pc^entry)&mask);
    const seen=new Set(),stack=new Set(),order=[];
    let cyclic=false;
    function visit(pc){
      if(stack.has(pc))cyclic=true;
      if(seen.has(pc))return;
      stack.add(pc);seen.add(pc);
      const op=bytes[pc],k=op>>4;
      const targets=[];
      if(k!==15)targets.push((pc+1)&255);
      if(k>=13)targets.push(branch(pc,op&15));
      for(const next of targets)if(!atEntry(next))visit(next);
      stack.delete(pc);order.push(pc);
    }
    visit(entry);
    const initial={guard:1,ram:Array.from({length:16},(_,i)=>digit(i)),
      reg:[digit(16),...[4,8,12].map(j=>leaf((upper>>>j)&15))],flags:digit(17),cost:0,
      counts:Array(wires.length).fill(0),hit:0,delta:0};
    const wiring=[];
    for(const mode of ["set","xor","add"])wires.forEach((w,i)=>{if(w.mode===mode)wiring.push(i)});
    function merge(a,b){
      if(!a)return b;
      const c=b.guard;
      if(and(a.guard,c))throw Error("overlapping paths");
      const pick=(x,y)=>choose(c,y,x);
      const zip=(x,y)=>x.map((r,i)=>pick(r,y[i]));
      return {guard:or(a.guard,c),ram:zip(a.ram,b.ram),reg:zip(a.reg,b.reg),flags:pick(a.flags,b.flags),
        cost:pick(a.cost,b.cost),counts:zip(a.counts,b.counts),hit:pick(a.hit,b.hit),delta:pick(a.delta,b.delta)};
    }
    const add=(a,b)=>apply("add",a,b,(x,y)=>(x+y)&15);
    const xor=(a,b)=>apply("xor",a,b,(x,y)=>x^y);
    function test(r,m,v){
      m&=15;
      return m?apply("test",r,leaf((m<<4)|(m&v)),(x,y)=>Number((x&(y>>4))===(y&15))):1;
    }
    function deliver(s,pc,next){
      const checks=board.checks[pc];
      if(!checks.length)return;
      const fired=[];
      for(const w of checks){
        if((next^w.pv)&w.pm)continue;
        let ok=test(s.flags,w.fm,w.fv);
        for(let i=0;i<4&&ok;i++)ok=and(ok,test(s.reg[i],w.rm>>>(4*i),w.rv>>>(4*i)));
        for(const [i,m,v] of w.ram)if(ok)ok=and(ok,test(s.ram[i],m,v));
        if(!ok)continue;
        fired.push([w.bit,ok]);
        if(w.bit&board.publish)s.hit=or(s.hit,ok);
      }
      if(!fired.length)return;
      const before=s.ram.slice();
      for(const j of wiring){
        const w=wires[j];
        let active=0;
        for(const [id,ok] of fired)if(id&w.trigger)active=or(active,ok);
        if(!active)continue;
        s.counts[j]=plus(s.counts[j],active);
        const from=w.field==="ram"?before[w.index]:w.field==="reg"?s.reg[w.index]:
          w.field==="flags"?s.flags:leaf((next>>>(4*w.index))&15);
        const value=apply("payload",from,leaf(((w.scale&15)<<4)|(w.bias&15)),(x,y)=>(x*(y>>4)+y)&15);
        const a=s.ram[w.digit];
        s.ram[w.digit]=choose(active,w.mode==="set"?value:w.mode==="xor"?xor(a,value):add(a,value),a);
      }
    }
    let end=null,steps=0;
    function step(pc,s,pending){
      if(++steps>4096)reject("symbolic path budget");
      const op=bytes[pc],k=op>>4,x=op&15,i=x>>2,a=s.reg[i],b=s.reg[x&3];
      let r=null,flags=s.flags;
      if(k===1||k===2){
        const y=k===1?b:xor(b,leaf(15));
        const total=plus(plus(a,y),k===2?1:0);
        r=apply("low",total,0,v=>v&15);
        const overflow=and(not(xor(bit(a,3),bit(y,3))),xor(bit(a,3),bit(r,3)));
        flags=plus(choose(bit(total,4),leaf(2),0),choose(overflow,leaf(8),0));
      }else if(k===3)r=apply("and",a,b,(u,v)=>u&v);
      else if(k===4)r=apply("or",a,b,(u,v)=>u|v);
      else if(k===5)r=xor(a,b);
      else if(k===6)r=xor(a,leaf(15));
      else if(k===7||k===8){
        r=k===7?add(a,a):apply("shr",a,0,v=>v>>1);
        flags=plus(choose(bit(flags,3),leaf(8),0),choose(bit(a,k===7?3:0),leaf(2),0));
      }else if(k===9)s.reg[0]=leaf(x);
      else if(k===10)s.reg[i]=b;
      else if(k===11)r=s.ram[x];
      else if(k===12)s.ram[x]=s.reg[0];
      if(r!==null){
        s.reg[k===11?0:i]=r;
        s.flags=apply("flags",flags,r,(f,v)=>(f&10)|(v===0?1:0)|((v&8)>>1));
      }
      s.cost=plus(s.cost,1);
      function edge(next,guard){
        if(!guard)return;
        const q={...s,guard,ram:s.ram.slice(),reg:s.reg.slice(),counts:s.counts.slice()};
        deliver(q,pc,next);
        if(atEntry(next)){
          q.delta=leaf((next-entry)&255);
          end=merge(end,q);
        }else pending.set(next,merge(pending.get(next),q));
      }
      const cond=k===13||k===14?bit(flags,k-13):k===15?1:0;
      edge((pc+1)&255,and(s.guard,not(cond)));
      if(cond)edge(branch(pc,x),and(s.guard,cond));
    }
    let pending=new Map([[entry,initial]]);
    if(cyclic){
      for(let t=0;t<256&&pending.size;t++){
        const current=pending;
        pending=new Map();
        for(const [pc,s] of current)step(pc,s,pending);
      }
      if(pending.size)reject("return exceeds 256 clocks");
    }else{
      for(const pc of order.reverse())if(pending.has(pc))step(pc,pending.get(pc),pending);
    }
    if(!end||end.guard!==1)reject("incomplete return");
    const bounds=d.limits(end.cost);
    if(bounds.max>256||bounds.min<1)reject("invalid clock bounds");
    for(let i=1;i<4;i++)if(end.reg[i]!==leaf((upper>>>(4*i))&15))reject("unrestored parameters");
    const next=[...end.ram,end.reg[0],end.flags].flatMap(r=>[0,1,2,3].map(i=>bit(r,i)));
    return {d,next,rewards:[end.cost,end.delta,...end.counts],hit:end.hit,steps,cyclic,bounds};
  }
  return {trace};
})();
if(typeof module!=="undefined")module.exports=PrismReturn;
