"use strict";
const {isDeepStrictEqual:equal}=require("node:util");
const {compile}=require("../../dispatch/web/compiler.js");
const {prepare,records,one,range}=require("../../confluence/web/stages.js");
class InvalidLaw extends Error{}
function need(ok,reason){
  if(!ok)throw new InvalidLaw(reason);
}
class Demand extends InvalidLaw{
  constructor(mask,why){super(why);this.mask=mask}
}
const slots=Array.from({length:16},(_,i)=>i);
const literal=slots.map(c=>({coef:slots.map(()=>0),c,deps:0,vary:0}));
const variable=slots.map(i=>({coef:slots.map(j=>Number(i===j)),c:0,deps:1<<i,vary:15}));
function combine(a,b,sign){
  const c=(a.c+sign*b.c)&15;
  if(!(a.deps|b.deps))return literal[c];
  const coef=Array(16);
  let bits=0,deps=0;
  for(let i=0;i<16;i++){
    const v=coef[i]=(a.coef[i]+sign*b.coef[i])&15;
    bits|=v;
    if(v)deps|=1<<i;
  }
  return deps?{coef,c,deps,vary:(bits|-bits)&15}:literal[c];
}
function logic(op,a,b){
  if(op===6)return combine(literal[15],a,-1);
  if(op===7)return combine(a,a,1);
  if(op===8){
    if(a.deps)throw new Demand(a.deps,"right shift");
    return literal[a.c>>1];
  }
  if(a===b)return op===5?literal[0]:a;
  if(!a.deps&&b.deps)[a,b]=[b,a];
  if(a.deps){
    if(!b.deps){
      if(b.c===0)return op===3?b:a;
      if(b.c===15)return op===3?a:op===4?b:combine(literal[15],a,-1);
      if(op===5&&b.c===8)return combine(a,b,1);
    }
    throw new Demand(a.deps|b.deps,"nonlinear inputs");
  }
  return literal[op===3?a.c&b.c:op===4?a.c|b.c:a.c^b.c];
}
function demand(value,why){
  if(value<0)throw new Demand(-value,why);
  return value;
}
const bitOf=(a,m)=>(a.vary&m)?-a.deps:Number(!!(a.c&m));
function observe(checks,pc,regs,flags,ram){
  let hits=0n;
  watch:for(const w of checks){
    if((pc^w.pv)&w.pm)continue;
    let pending=0;
    for(let i=0;i<4;i++){
      const m=(w.rm>>(4*i))&15,a=regs[i];
      if((a.c^(w.rv>>(4*i)))&m&~a.vary)continue watch;
      if(a.vary&m)pending|=a.deps;
      if(w.fm&(1<<i)){
        if(flags[i]<0)pending|=-flags[i];
        else if(flags[i]!==((w.fv>>i)&1))continue watch;
      }
    }
    for(const [i,m,v] of w.ram){
      const a=ram[i];
      if((a.c^v)&m&~a.vary)continue watch;
      if(a.vary&m)pending|=a.deps;
    }
    if(pending)throw new Demand(pending,"observation");
    hits|=w.bit;
  }
  return hits;
}
function row(board,guard,controls,payload,q){
  const regs=Array.from({length:4},(_,i)=>literal[(guard.regs>>(4*i))&15]);
  const flags=regs.map((_,i)=>(guard.flags>>i)&1);
  const ram=variable.slice();
  for(let i=0;i<controls.length;i++)ram[controls[i]]=literal[(q>>(4*i))&15];
  let pc=guard.pc,cost=0,read=0,write=0,first=0,mask="0";
  do{
    need(++cost<=256,"return horizon");
    const old=pc,byte=board.bytes[old],op=byte>>4,k=byte&15,d=k>>2;
    const a=regs[d],b=regs[k&3];
    pc=(old+1)&255;
    let z;
    if(op===1||op===2){
      z=combine(a,b,op===1?1:-1);
      const depends=a.deps|b.deps;
      if(op===2&&a===b){
        flags[1]=1;flags[3]=0;
      }else if(depends){
        flags[1]=flags[3]=-depends;
      }else{
        flags[1]=Number(op===1?a.c+b.c>15:a.c>=b.c);
        const signed=x=>x<8?x:x-16;
        const exact=signed(a.c)+(op===1?1:-1)*signed(b.c);
        flags[3]=Number(exact< -8||exact>7);
      }
    }else if(op>=3&&op<=8){
      z=logic(op,a,b);
      if(op===7||op===8)flags[1]=bitOf(a,op===7?8:1);
    }else if(op===9)regs[0]=literal[k];
    else if(op===10)regs[d]=b;
    else if(op===11){
      read|=(1<<k)&~write;
      z=ram[k];
    }else if(op===12){
      write|=1<<k;
      ram[k]=regs[0];
    }else if(op>=13&&k!==1){
      if(op===15||demand(flags[op-13],"branch"))pc=(old+(k<8?k:k-16))&255;
    }
    if(z){
      regs[op===11?0:d]=z;
      flags[0]=(z.c&~z.vary)?0:z.deps?-z.deps:1;
      flags[2]=bitOf(z,8);
    }
    if(!first&&board.checks[old].length){
      const hit=observe(board.checks[old],pc,regs,flags,ram);
      if(hit){first=cost;mask=String(hit)}
    }
  }while(pc!==guard.pc);
  for(let i=0;i<4;i++){
    need(!regs[i].deps&&regs[i].c===((guard.regs>>(4*i))&15),"register guard");
    need(demand(flags[i],"unresolved flags")===((guard.flags>>i)&1),"flag guard");
  }
  let next=0,missing=0;
  for(let i=0;i<controls.length;i++){
    const v=ram[controls[i]];
    next|=v.c<<(4*i);
    missing|=v.deps;
  }
  if(missing)throw new Demand(missing,"controller feedback");
  const matrix=payload.map(i=>payload.map(j=>ram[i].coef[j]).concat(ram[i].c));
  return {next,cost,read,write,first,mask,matrix};
}
function context(devices,wires){
  need(devices.length===1&&!wires.length,"board scope");
  const [d,w]=records(devices,wires);
  compile(d,w,"dense");
  const board=prepare(d,w);
  need(board.mask===255,"short PC phase");
  const {rom,watches,publish}=d[0];
  need(watches.reduce((n,t)=>n+(t.ram?.length||0),0)<=256,"predicate budget");
  return {board,binding:{rom,watches,publish:String(publish)}};
}
function derive({board,binding},guard,controls){
  const payload=slots.filter(i=>!controls.includes(i));
  const rows=Array.from({length:16**controls.length},(_,q)=>row(board,guard,controls,payload,q));
  return {version:2,binding,controls,guard,rows};
}
function verify(devices,wires,claim){
  need(claim?.version===2&&Array.isArray(claim.controls)&&[1,2].includes(claim.controls.length),"control shape");
  const controls=Array.from(claim.controls,i=>range(i,15));
  need(controls.length===new Set(controls).size,"repeated controller");
  need(Array.isArray(claim.rows)&&claim.rows.length===16**controls.length,"row count");
  const ctx=context(devices,wires),g=claim.guard;
  const guard={pc:range(g.pc,255),regs:range(g.regs,65535),flags:range(g.flags,15)};
  need(equal(ctx.binding,claim.binding),"executable or observation binding");
  const checked=derive(ctx,guard,controls);
  need(equal(checked,claim),"incorrect law");
  return checked;
}
function discover(devices,wires,states){
  try{
    const ctx=context(devices,wires);
    const {pc,regs,flags}=one(states),guard={pc,regs,flags};
    let chosen=0;
    for(;;){
      const controls=slots.filter(i=>chosen&(1<<i));
      if(controls.length>2)return null;
      try{
        const law=derive(ctx,guard,controls);
        if(controls.length)return law;
        const matrix=law.rows[0].matrix;
        const deps=matrix.map(r=>slots.reduce((m,j)=>r[j]?m|(1<<j):m,0));
        for(const i of slots){
          let closure=1<<i;
          for(let before=0;closure!==before;){
            before=closure;
            for(const j of slots)if(closure&(1<<j))closure|=deps[j];
          }
          if(!(closure&(closure-1)))return derive(ctx,guard,[i]);
          const rest=closure&(closure-1);
          if(!chosen&&!(rest&(rest-1)))chosen=closure;
        }
        if(!chosen)return null;
      }catch(e){
        if(!(e instanceof Demand)||!(e.mask&~chosen))throw e;
        chosen|=e.mask;
      }
    }
  }catch(e){
    if(e instanceof InvalidLaw)return null;
    throw e;
  }
}
module.exports={verify,discover,InvalidLaw};
