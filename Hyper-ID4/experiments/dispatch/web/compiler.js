"use strict";
const ID4 = (() => {
  const maxMask=(1n<<64n)-1n;
  const range=(v,lo,hi)=>{
    if(!Number.isSafeInteger(v)||v<lo||v>hi)throw RangeError("integer outside range");
    return v;
  };
  const mask=v=>{
    if(typeof v!=="bigint"||v<0n||v>maxMask)throw RangeError("watch mask");
    return v;
  };
  function list(v,min,max){
    if(!Array.isArray(v)||v.length<min||v.length>max)throw TypeError("invalid array");
    for(let i=0;i<v.length;i++)if(!(i in v))throw TypeError("missing array element");
    return v;
  }
  function clone(s){
    return {pc:s.pc,regs:s.regs,flags:s.flags,ram:s.ram.slice()};
  }
  function input(s){
    range(s.pc,0,255);
    range(s.regs,0,65535);
    range(s.flags,0,15);
    for(const digit of list(s.ram,16,16))range(digit,0,15);
    return clone(s);
  }
  function field(w,k,cap){
    const [m,v]=list(w[k]===undefined?[0,0]:w[k],2,2);
    range(m,0,cap);
    return [m,range(v,0,k==="flags"?255:cap)&m];
  }
  function lowerWatch(w,i){
    const [om,ov]=field(w,"op",255),[pm,pv]=field(w,"pc",255);
    const [rm,rv]=field(w,"regs",65535),[fm,fv]=field(w,"flags",15);
    const ram=[];
    for(const item of list(w.ram===undefined?[]:w.ram,0,256)){
      const [d,m,v]=list(item,3,3);
      ram.push(range(d,0,15),range(m,0,15),range(v,0,15)&m);
    }
    if(Object.keys(w).some(k=>!["op","pc","regs","flags","ram"].includes(k)))throw TypeError("unknown watch field");
    return {om,ov,pm,pv,rm,rv,fm,fv,ram,bit:1n<<BigInt(i)};
  }
  function lowerDevice(d){
    const bytes=list(d.rom,1,256),words=list(d.watches,0,64).map(lowerWatch);
    for(const op of bytes)range(op,0,255);
    let live=0n,edges=0;
    const program=Array.from({length:256},(_,pc)=>{
      const op=bytes[pc]||0,kind=op>>4,x=op&15,to=(x>>2)*4;
      const branch=(pc+((x^8)-8))&255, fall=kind===15?branch:(pc+1)&255;
      const cond=kind===13?1:kind===14?2:0;
      const checks=[];
      for(const w of words){
        if((op&w.om)!==w.ov)continue;
        if((fall&w.pm)!==w.pv&&(!cond||(branch&w.pm)!==w.pv))continue;
        if(kind===9&&(x&w.rm&15)!==(w.rv&15))continue;
        if(kind===12){
          let ok=true;
          for(let i=0;i<w.ram.length;i+=3)
            if(w.ram[i]===x&&((w.ram[i+2]^w.rv)&w.ram[i+1]&w.rm))ok=false;
          if(!ok)continue;
        }
        checks.push(w);
        live|=w.bit;
        edges++;
      }
      return {kind,x,to,from:(x&3)*4,branch,fall,cond,checks};
    });
    return {program,live,publish:mask(d.publish)&live,edges};
  }
  function step(s,program){
    const p=program[s.pc], a=(s.regs>>>p.to)&15, b=(s.regs>>>p.from)&15;
    let value=-1, to=p.to, f=s.flags;
    s.pc=(f&p.cond)?p.branch:p.fall;
    switch(p.kind){
      case 1:case 2:{
        const y=p.kind===2?b^15:b;
        value=a+y+Number(p.kind===2);
        f=(~(a^y)&(a^value)&8)|((value>>>3)&2);
        break;
      }
      case 3:value=a&b;break;
      case 4:value=a|b;break;
      case 5:value=a^b;break;
      case 6:value=a^15;break;
      case 7:value=a<<1;f=(f&8)|((a>>2)&2);break;
      case 8:value=a>>1;f=(f&8)|((a&1)<<1);break;
      case 9:s.regs=(s.regs&65520)|p.x;break;
      case 10:s.regs=(s.regs&~(15<<to))|(b<<to);break;
      case 11:value=s.ram[p.x];to=0;break;
      case 12:s.ram[p.x]=s.regs&15;break;
    }
    if(value>=0){
      value&=15;
      s.regs=(s.regs&~(15<<to))|(value<<to);
      s.flags=(f&10)|((value&8)>>1)|Number(value===0);
    }
    let bits=0n;
    scan:for(let j=0;j<p.checks.length;j++){
      const w=p.checks[j];
      if((s.pc&w.pm)!==w.pv||(s.regs&w.rm)!==w.rv||(s.flags&w.fm)!==w.fv)continue;
      for(let k=0;k<w.ram.length;k+=3)if((s.ram[w.ram[k]]&w.ram[k+1])!==w.ram[k+2])continue scan;
      bits|=w.bit;
    }
    return bits;
  }
  function identical(s,t){
    if(s.pc!==t.pc||s.regs!==t.regs||s.flags!==t.flags)return false;
    for(let k=0;k<16;k++)if(s.ram[k]!==t.ram[k])return false;
    return true;
  }
  function compile(devices,wires,policy="auto"){
    if(!["auto","sparse","dense"].includes(policy))throw RangeError("policy");
    const units=list(devices,1,65536).map(lowerDevice), n=units.length;
    const parent=Array.from({length:n},(_,i)=>i);
    function root(i){
      while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
      return i;
    }
    const all=[];
    list(wires,0,1048576).forEach((w,id)=>{
      const a=range(w.source,0,n-1), b=range(w.target,0,n-1);
      const field=["ram","reg","flags","pc"].indexOf(w.field);
      const phase=["set","xor","add"].indexOf(w.mode);
      if(field<0||phase<0||!mask(w.trigger))throw RangeError("wire");
      const index=range(w.index,0,[15,3,0,1][field]);
      const digit=range(w.digit,0,15),scale=range(w.scale,-128,127),bias=range(w.bias,-128,127);
      const trigger=w.trigger&units[a].live;
      if(!trigger)return;
      const noop=phase!==0&&!(scale&15)&&!(bias&15);
      if(!noop&&(trigger&~units[a].publish))parent[root(a)]=root(b);
      all.push({a,b,id,trigger,index,field,phase,digit,scale,bias,noop});
    });
    all.sort((a,b)=>a.phase-b.phase||a.id-b.id);
    const ids=parent.map((_,i)=>root(i)), parts=new Map();
    for(let i=0;i<n;i++){
      if(!parts.has(ids[i]))parts.set(ids[i],{members:[],edges:[],visible:false});
      const g=parts.get(ids[i]);
      g.members.push(i);
      g.visible||=!!units[i].publish;
    }
    for(const w of all)if(w.noop||ids[w.a]===ids[w.b])parts.get(ids[w.a]).edges.push(w);
    const groups=[...parts.values()].sort((a,b)=>Number(b.visible)-Number(a.visible));
    const competing=groups.filter(g=>g.visible).length>1;
    const flat={members:units.map((_,i)=>i),edges:all};
    const m=wires.length, data=new Int8Array(m);
    function deliver(edges,states,hits,counts){
      for(let k=0;k<edges.length;k++){
        const w=edges[k];
        if(!(w.trigger&hits[w.a])){data[k]=-1;continue}
        counts[w.id]++;
        if(w.noop){data[k]=-1;continue}
        const s=states[w.a];
        const x=w.field===0?s.ram[w.index]:w.field===1?(s.regs>>>(4*w.index))&15:
          w.field===2?s.flags:(s.pc>>>(4*w.index))&15;
        data[k]=(x*w.scale+w.bias)&15;
      }
      for(let k=0;k<edges.length;k++){
        if(data[k]===-1)continue;
        const w=edges[k],ram=states[w.b].ram,v=data[k],old=ram[w.digit];
        ram[w.digit]=w.phase===0?v:w.phase===1?v^old:(v+old)&15;
      }
    }
    function local(g,states,hits,counts,cap,fold){
      const a=g.members;
      let mark=fold?a.map(i=>clone(states[i])):null;
      let origin=0,span=1,streak=0,skip=0;
      let before=fold?g.edges.map(w=>counts[w.id]):null;
      for(let t=1;;++t){
        let raw=false,expose=false;
        for(let k=0;k<a.length;k++){
          const i=a[k],p=units[i],h=step(states[i],p.program);
          hits[i]=h;
          if(h){raw=true;if(h&p.publish)expose=true}
        }
        if(t===cap||expose)return {elapsed:t,steps:(t-skip)*a.length,folded:skip*a.length,expose};
        if(raw)deliver(g.edges,states,hits,counts);
        if(!mark)continue;
        let same=true;
        for(let k=0;k<a.length;k++)if(!identical(states[a[k]],mark[k])){same=false;break}
        if(same){
          const period=t-origin, reps=Math.floor((cap-t-1)/period);
          skip=reps*period;
          t+=skip;
          for(let k=0;k<g.edges.length;k++){
            const id=g.edges[k].id;
            counts[id]+=(counts[id]-before[k])*reps;
          }
          mark=null;
        }else if(++streak===span){
          origin=t;span*=2;streak=0;
          for(let k=0;k<a.length;k++)mark[k]=clone(states[a[k]]);
          for(let k=0;k<g.edges.length;k++)before[k]=counts[g.edges[k].id];
        }
      }
    }
    let recent="",spacing=Infinity;
    const cost={dense:0,sparse:0}, attempts={dense:0,sparse:0};
    function choose(limit){
      if(policy!=="auto")return policy;
      const horizon=Math.min(spacing,limit);
      if(horizon<128)return "dense";
      if(horizon>=4096)return "sparse";
      if(!attempts.sparse)return "sparse";
      if(!attempts.dense)return "dense";
      if((attempts.dense+attempts.sparse)%32===0)return recent==="dense"?"sparse":"dense";
      const bias=recent==="sparse"?1.2:0.84;
      return cost.sparse<bias*cost.dense?"sparse":"dense";
    }
    function run(inputStates,limit){
      range(limit,0,Math.min(2**48,Math.floor(Number.MAX_SAFE_INTEGER/(2*n))));
      const states=list(inputStates,n,n).map(input);
      const hits=Array(n).fill(0n),counts=Array(m).fill(0);
      const work={mode:choose(limit),steps:0,folded:0,replays:0,switches:0,groups:groups.length};
      let elapsed=0,exposed=false;
      while(elapsed<limit&&!exposed){
        const left=limit-elapsed;
        const mode=policy==="auto"&&elapsed>=4096&&left>=4096?"sparse":choose(left);
        const start=performance.now();
        if(recent&&recent!==mode)work.switches++;
        recent=mode;work.mode=mode;
        let dt=mode==="dense"&&policy==="auto"?Math.min(left,4096):left;
        if(mode==="sparse"&&competing)dt=Math.min(dt,Math.max(1024,elapsed*2));
        if(mode==="dense"){
          const q=local(flat,states,hits,counts,dt,false);
          work.steps+=q.steps;
          dt=q.elapsed;
          exposed=q.expose;
        }else{
          const entry=states.map(clone),base=counts.slice(),runs=[];
          for(const g of groups){
            const q=local(g,states,hits,counts,dt,true);
            work.steps+=q.steps;
            dt=q.elapsed;
            runs.push(q);
          }
          let hot=-1;
          for(let i=0;i<groups.length;i++){
            const g=groups[i];
            let q=runs[i];
            if(q.elapsed>dt){
              work.replays++;
              for(const k of g.members)states[k]=entry[k];
              for(const w of g.edges)counts[w.id]=base[w.id];
              q=local(g,states,hits,counts,dt,true);
              if(q.elapsed!==dt)throw Error("invalid replay");
              work.steps+=q.steps;
            }
            if(q.expose&&hot<0)hot=i;
            work.folded+=q.folded;
          }
          exposed=hot>=0;
          if(hot>0)[groups[0],groups[hot]]=[groups[hot],groups[0]];
        }
        deliver(all,states,hits,counts);
        elapsed+=dt;
        const sample=Math.max(0.0001,performance.now()-start)/dt;
        cost[mode]=cost[mode]?0.75*cost[mode]+0.25*sample:sample;
        attempts[mode]++;
      }
      for(let i=0;i<n;i++)hits[i]&=units[i].publish;
      if(exposed)spacing=Number.isFinite(spacing)?(spacing+3*elapsed)/4:elapsed;
      else if(limit&&Number.isFinite(spacing))spacing=Math.max(spacing,elapsed);
      return {states,hits,elapsed,counts,work};
    }
    const info=()=>({groups:groups.length,liveWires:all.length,candidates:units.reduce((a,d)=>a+d.edges,0),
      live:units.map(d=>d.live),spacing,cost:{...cost},attempts:{...attempts}});
    return {run,info};
  }
  return {compile};
})();
if(typeof module!=="undefined")module.exports=ID4;
