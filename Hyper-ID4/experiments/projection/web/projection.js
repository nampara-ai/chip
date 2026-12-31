"use strict";
const Projection=(()=>{
  const legacy=typeof module==="undefined"?ID4:require("../../dispatch/web/compiler.js");
  const width=21,base=65536;
  const cap=Object.freeze({devices:64,wires:512,clocks:256,paths:32,nodes:12000,visits:32768,words:200000});
  class Reject extends Error{}
  function requireFit(ok,reason){if(!ok)throw new Reject(reason)}
  const lo=x=>x&15;
  function read(s,j){
    return j<4?(s.regs>>>(j*4))&15:j===4?s.flags:s.ram[j-5];
  }
  function gcd(a,b){while(b){const c=a%b;a=b;b=c}return a}
  function image(d,absolute){
    const bytes=Array.from({length:256},(_,i)=>d.rom[i]||0);
    let period=256;
    if(!absolute&&!d.watches.some(w=>w.pc&&w.pc[0])){
      for(let p=1;p<256;p*=2){
        if(bytes.every((v,i)=>bytes[i%p]===v)){period=p;break}
      }
    }
    return {bytes,period,watches:d.watches,publish:d.publish,out:[]};
  }
  function describe(devices,wires){
    requireFit(devices.length<=cap.devices&&wires.length<=cap.wires,"network size");
    const ops=["set","xor","add"];
    const links=wires.map((w,k)=>({...w,k,order:ops.indexOf(w.mode)}));
    const absolute=new Set(links.filter(w=>w.field==="pc").map(w=>w.source));
    const units=devices.map((d,i)=>image(d,absolute.has(i)));
    for(const w of links)units[w.source].out.push(w);
    links.sort((a,b)=>a.order-b.order||a.k-b.k);
    for(const u of units){
      const relevant=u.out.reduce((m,w)=>m|w.trigger,u.publish);
      u.tests=u.bytes.map(op=>u.watches.flatMap((w,j)=>{
        const bit=1n<<BigInt(j);
        if(!(bit&relevant)||(w.op&&((op^w.op[1])&w.op[0])))return [];
        const fields=[];
        if(w.regs)for(let r=0;r<4;r++){
          const m=lo(w.regs[0]>>>(4*r));
          if(m)fields.push([r,m,lo(w.regs[1]>>>(4*r))&m]);
        }
        if(w.flags)fields.push([4,w.flags[0],w.flags[1]&w.flags[0]]);
        for(const [k,m,v] of w.ram||[])fields.push([5+k,m,v&m]);
        return [{fields,pc:w.pc,visible:!!(u.publish&bit),links:u.out.filter(a=>a.trigger&bit)}];
      }));
    }
    return {units,links};
  }
  function schedule(u,start){
    const written=new Uint8Array(width);
    let pcs=[start],visits=0;
    for(let t=1;t<=cap.clocks;t++){
      const next=new Set();
      for(const pc of pcs){
        const op=u.bytes[pc],k=op>>4,x=lo(op);
        if(k>0&&k<9||k===10)written[x>>2]=1;
        if(k===9||k===11)written[0]=1;
        if(k>0&&k<9||k===11)written[4]=1;
        if(k===12)written[5+x]=1;
        if(k>=13)next.add((pc+((x^8)-8))&255);
        if(k!==15)next.add((pc+1)&255);
      }
      visits+=pcs.length;
      requireFit(next.size<=cap.paths,"path capacity");
      pcs=Array.from(next);
      if(pcs.length===1&&(pcs[0]-start)%u.period===0)
        return {written,visits,t,stride:(pcs[0]-start)&255};
    }
    throw new Reject("no synchronous return");
  }
  function graph(){
    const nodes=[],known=new Map(),masks=new Map();
    let operations=0;
    function node(op,args,key){
      if(known.has(key))return known.get(key);
      requireFit(nodes.length<cap.nodes,"expression capacity");
      const id=base+nodes.length;
      nodes.push({op,args});
      known.set(key,id);
      return id;
    }
    const input=i=>node("input",[],i);
    function binary(op,a,b){
      requireFit(++operations<=1000000,"expression work");
      if(a<base&&b<base){
        switch(op){
          case "+":return a+b;
          case "&":return a&b;
          case "|":return a|b;
          case "^":return a^b;
          case "*":return a*b;
          case ">>":return a>>b;
          case "<<":return a<<b;
          case "==":return Number(a===b);
        }
      }
      if(op!==">>"&&op!=="<<"&&a<b)[a,b]=[b,a];
      if(a===b){
        if(op==="&"||op==="|")return a;
        if(op==="^")return 0;
        if(op==="==")return 1;
      }
      if(!b){
        if(op==="&"||op==="*")return 0;
        if(op!=="==")return a;
      }
      if(b===1&&op==="*")return a;
      if(op==="&"&&a>=base){
        const u=nodes[a-base];
        if(u.op==="input"&&b===15)return a;
        if(u.op==="&"&&b<base&&u.args[1]<base)return binary("&",u.args[0],b&u.args[1]);
        if(u.op==="|"&&b<16){
          const slot=a*16+b;
          if(!masks.has(slot))masks.set(slot,binary("|",binary("&",u.args[0],b),binary("&",u.args[1],b)));
          return masks.get(slot);
        }
      }
      return node(op,[a,b],op+" "+a+" "+b);
    }
    function mux(a,b,c){
      if(a<base)return a?b:c;
      if(b===c)return b;
      if(b===1&&c===0)return a;
      return node("?",[a,b,c],"? "+a+" "+b+" "+c);
    }
    const and=(a,b)=>binary("&",a,b),or=(a,b)=>binary("|",a,b),xor=(a,b)=>binary("^",a,b);
    const sum=(a,b)=>binary("+",a,b),eq=(a,b)=>binary("==",a,b);
    const shr=(a,b)=>binary(">>",a,b),shl=(a,b)=>binary("<<",a,b);
    const mul=(a,b)=>binary("*",a,b);
    function step(old,op){
      const x=old.slice(),k=op>>4,arg=lo(op),d=arg>>2,a=x[d],b=x[arg&3];
      let f=x[4],r;
      switch(k){
        case 1:case 2:{
          const y=k===1?b:xor(b,15);
          r=sum(sum(a,y),k===2?1:0);
          const ov=and(and(xor(xor(a,y),15),xor(a,r)),8);
          f=or(ov,and(shr(r,3),2));break;
        }
        case 3:r=and(a,b);break;
        case 4:r=or(a,b);break;
        case 5:r=xor(a,b);break;
        case 6:r=xor(a,15);break;
        case 7:r=shl(a,1);f=or(and(f,8),and(shr(a,2),2));break;
        case 8:r=shr(a,1);f=or(and(f,8),shl(and(a,1),1));break;
        case 9:x[0]=arg;break;
        case 10:x[d]=b;break;
        case 11:r=x[5+arg];break;
        case 12:x[5+arg]=x[0];break;
      }
      if(r!==undefined){
        const v=and(r,15);
        x[k===11?0:d]=v;
        x[4]=or(or(and(f,10),shr(and(v,8),1)),eq(v,0));
      }
      return x;
    }
    return {nodes,input,step,mux,and,or,xor,sum,eq,mul};
  }
  function trace(layout,states){
    const {units,links}=layout,n=units.length,m=links.length;
    const starts=states.map((s,i)=>s.pc%units[i].period);
    const plans=units.map((u,i)=>schedule(u,starts[i]));
    const clocks=plans.reduce((a,p)=>a/gcd(a,p.t)*p.t,1);
    requireFit(clocks<=cap.clocks,"combined period");
    requireFit(plans.reduce((a,p)=>a+p.visits*(clocks/p.t),0)<=cap.visits,"schedule capacity");
    const pcStrides=plans.map(p=>(p.stride*(clocks/p.t))&255);
    for(const w of links)plans[w.target].written[5+w.digit]=1;
    const g=graph(),{and,or,xor,eq,mux,sum,mul}=g;
    const inputs=[],guards=[];
    let frontier=states.map((s,i)=>{
      const x=Array.from({length:width},(_,j)=>{
        const id=i*width+j;
        if(plans[i].written[j])return inputs[id]=g.input(id);
        const value=read(s,j);
        guards.push([i,j,value]);
        return inputs[id]=value;
      });
      return new Map([[starts[i],{x,gate:1}]]);
    });
    const counts=Array(m).fill(0);
    let seen=0;
    function join(map,pc,gate,x){
      if(!gate)return;
      const other=map.get(pc);
      if(!other){map.set(pc,{gate,x:x.slice()});return}
      for(let j=0;j<width;j++)other.x[j]=mux(gate,x[j],other.x[j]);
      other.gate=or(gate,other.gate);
    }
    for(let t=0;t<clocks;t++){
      const fire=Array(m).fill(0),values=Array(m).fill(0);
      frontier=frontier.map((pcs,i)=>{
        const u=units[i],out=new Map();
        for(const [pc,st] of pcs){
          const op=u.bytes[pc],k=op>>4,x=g.step(st.x,op);
          const jump=(pc+((lo(op)^8)-8))&255;
          function edge(to,gate){
            if(!gate)return;
            for(const w of u.tests[pc]){
              if(w.pc&&((to^w.pc[1])&w.pc[0]))continue;
              let hit=gate;
              for(const [j,mask,v] of w.fields)hit=and(hit,eq(and(x[j],mask),v));
              if(!hit)continue;
              if(w.visible)seen=or(seen,hit);
              for(const a of w.links){
                const raw=a.field==="ram"?x[5+a.index]:a.field==="reg"?x[a.index]:
                  a.field==="flags"?x[4]:lo(to>>>(4*a.index));
                const v=and(sum(mul(raw,lo(a.scale)),lo(a.bias)),15);
                values[a.k]=fire[a.k]?mux(hit,v,values[a.k]):v;
                fire[a.k]=or(fire[a.k],hit);
              }
            }
            join(out,to,gate,x);
          }
          if(k===13||k===14){
            const mask=k===13?1:2,c=eq(and(x[4],mask),mask);
            edge(jump,and(st.gate,c));
            edge((pc+1)&255,and(st.gate,xor(c,1)));
          }else edge(k===15?jump:(pc+1)&255,st.gate);
        }
        return out;
      });
      for(const a of links){
        const h=fire[a.k];
        if(!h)continue;
        counts[a.k]=sum(counts[a.k],h);
        const j=5+a.digit,v=values[a.k];
        if(a.order&&v===0)continue;
        for(const {x} of frontier[a.target].values()){
          const y=x[j];
          const z=a.order===0?v:a.order===1?xor(y,v):and(sum(y,v),15);
          x[j]=mux(h,z,y);
        }
      }
    }
    const outputs=[];
    for(const [i,pcs] of frontier.entries()){
      const end=(starts[i]+pcStrides[i])&255;
      requireFit(pcs.size===1&&pcs.has(end),"unresolved join");
      outputs.push(...pcs.get(end).x);
    }
    return {states:n,starts,periods:units.map(u=>u.period),guards,inputs,outputs,counts,
      seen,clocks,pcStrides,nodes:g.nodes,links};
  }
  function deps(ir,roots){
    const refs=new Set(),todo=roots.slice();
    while(todo.length){
      const v=todo.pop();
      if(v<base||refs.has(v))continue;
      refs.add(v);
      for(const a of ir.nodes[v-base].args)todo.push(a);
    }
    return refs;
  }
  function reduce(ir){
    const {inputs,outputs,counts,links,seen}=ir;
    const source=new Map();
    const writes=[];
    for(let i=0;i<inputs.length;i++)if(outputs[i]!==inputs[i]){
      writes.push(i);source.set(inputs[i],i);
    }
    const reads=roots=>{
      const a=new Set();
      for(const v of deps(ir,roots))if(source.has(v))a.add(source.get(v));
      return a;
    };
    const uses=writes.map(i=>reads([outputs[i]]));
    const observe=reads(counts.concat(seen));
    let live=new Set(writes),history=0;
    while(live.size){
      const need=new Set(observe);
      writes.forEach((i,k)=>{if(live.has(i))for(const j of uses[k])need.add(j)});
      if(live.size===need.size)break;
      live=need;
      history++;
    }
    const owners=Array.from({length:ir.states},(_,i)=>i);
    for(const w of links)if(counts[w.k]&&(w.mode==="set"||lo(w.scale)||lo(w.bias))){
      const a=owners[w.source],b=owners[w.target];
      if(a!==b)for(let i=0;i<ir.states;i++)if(owners[i]===b)owners[i]=a;
    }
    const ids=Array.from(new Set(owners));
    const parts=ids.map(j=>owners.flatMap((k,i)=>k===j?[i]:[]));
    const whole=[owners.map((_,i)=>i)];
    return Object.assign(ir,{history,live,writes,parts,whole,liveBits:4*live.size,
      constantBits:4*(inputs.length-writes.length)});
  }
  function accepts(ir,states){
    for(let i=0;i<states.length;i++)if(states[i].pc%ir.periods[i]!==ir.starts[i])return false;
    for(let k=0;k<ir.guards.length;k++){
      const [i,j,v]=ir.guards[k];
      if(read(states[i],j)!==v)return false;
    }
    return true;
  }
  function operand(i,c){
    const s="s["+Math.floor(i/width)+"]",j=i%width;
    if(j<4)return "(("+s+".regs>>"+4*j+")&15)";
    if(j===4)return s+".flags";
    return c?"id4_get_ram("+s+","+(j-5)+")":s+".ram["+(j-5)+"]";
  }
  function emit(ir,members,c){
    const {nodes,inputs,outputs,live,seen,history,counts,links}=ir;
    const same=new Set(members),writes=ir.writes.filter(i=>same.has(Math.floor(i/width)));
    const key=writes.filter(i=>live.has(i));
    const wires=links.filter(w=>same.has(w.source)&&counts[w.k]).map(w=>w.k);
    const ids=new Map();
    for(let i=0;i<inputs.length;i++)if(inputs[i]>=base)ids.set(inputs[i],i);
    const refs=deps(ir,[...writes.map(i=>outputs[i]),...wires.map(k=>counts[k]),seen]);
    const code=[],line=s=>code.push(s),word=c?"uint32_t ":"let ",num=c?"uint64_t ":"let ";
    const ref=v=>v<base?String(v):ids.has(v)?"x"+ids.get(v):"v"+(v-base);
    const tmp=c?"const uint32_t ":"const ";
    const local=new Set(writes);
    for(const v of refs)if(ids.has(v)){
      const i=ids.get(v);
      requireFit(same.has(Math.floor(i/width)),"cross-group input");
      local.add(i);
    }
    for(const i of local)line(word+"x"+i+"="+operand(i,c)+";");
    for(const i of key)line(word+"m"+i+"=x"+i+";");
    for(const k of wires)line(num+"w"+k+"=0,b"+k+"=0;");
    line(num+"t=0,origin=0,span=1,jump=0;");
    if(c)line("(void)s;(void)z;");
    function body(fields,visible){
      const needed=deps(ir,[...fields.map(i=>outputs[i]),...wires.map(k=>counts[k]),visible]);
      for(const v of Array.from(needed).sort((a,b)=>a-b)){
        const {op,args}=nodes[v-base];
        if(op==="input")continue;
        const [a,b,d]=args.map(ref);
        const value=op==="?"?a+"?"+b+":"+d:op==="=="?"("+a+"=="+b+"?1:0)":a+op+b;
        line(tmp+ref(v)+"="+value+";");
      }
      if(visible)line("if("+ref(visible)+")break;");
      for(const i of fields)if(ids.has(outputs[i]))line(tmp+"y"+i+"="+ref(outputs[i])+";");
      for(const k of wires)line("w"+k+"+="+ref(counts[k])+";");
      for(const i of fields)line("x"+i+"="+(ids.has(outputs[i])?"y"+i:ref(outputs[i]))+";");
      line("++t;");
    }
    const stop=history?"n-"+history:"n";
    line(num+"end="+(history?"n>"+history+"?"+stop+":0":"n")+";");
    line("while(t<end){");
    body(seen?writes:key,seen);
    line("if(!jump){");
    line("if("+(key.map(i=>"m"+i+"==x"+i).join("&&")||"1")+"){");
    line(num+"p=t-origin,reps="+(c?"(end-t)/p":"Math.floor((end-t)/p)")+";");
    for(const k of wires)line("w"+k+"+=(w"+k+"-b"+k+")*reps;");
    line("jump=reps*p;t+=jump;");
    line("}else if(t-origin==span){");
    for(const i of key)line("m"+i+"=x"+i+";");
    for(const k of wires)line("b"+k+"=w"+k+";");
    line("origin=t;span*=2;");
    line("}}}");
    if(history){
      line("if(t==end)while(t<n){");
      body(writes,seen);
      line("}");
    }
    for(const i of members){
      const s="s["+i+"]",stride=ir.pcStrides[i];
      if(stride)line(s+".pc=("+s+".pc+(t&255)*"+stride+")&255;");
      const regs=writes.filter(k=>Math.floor(k/width)===i&&k%width<4);
      if(regs.length){
        const mask=regs.reduce((m,k)=>m^(15<<(4*(k%width))),65535);
        line(s+".regs=("+s+".regs&"+mask+")|"+regs.map(k=>"(x"+k+"<<"+4*(k%width)+")").join("|")+";");
      }
    }
    for(const i of writes)if(i%width>=4){
      const j=i%width,s="s["+Math.floor(i/width)+"]";
      if(j===4)line(s+".flags=x"+i+";");
      else if(c)line(s+".ram=id4_set_ram("+s+".ram,"+(j-5)+",x"+i+");");
      else line(operand(i,c)+"=x"+i+";");
    }
    for(const k of wires)line("z["+k+"]=w"+k+";");
    const factor=members.length*ir.clocks;
    line((c?"a->":"a.")+"folded+=jump*"+factor+";");
    line((c?"a->":"a.")+"compiled+=(t-jump)*"+factor+";");
    line("return t;");
    return code.join("\n");
  }
  function lower(ir,which){
    const parts=which==="parts"?ir.parts:ir.whole;
    const source=parts.map(g=>emit(ir,g,false));
    const length=source.reduce((s,x)=>s+x.length,0);
    requireFit(length<=cap.words,"source size");
    const kernels=source.map(s=>new Function("s","z","n","a",'"use strict";\n'+s));
    return {kernels,length,which};
  }
  function duplicate(s){
    return {pc:s.pc,regs:s.regs,flags:s.flags,ram:s.ram.slice()};
  }
  function valid(states,n){
    if(!Array.isArray(states)||states.length!==n)return false;
    for(const s of states){
      if(!s||!Number.isInteger(s.pc)||s.pc<0||s.pc>255||
         !Number.isInteger(s.regs)||s.regs<0||s.regs>65535||
         !Number.isInteger(s.flags)||s.flags<0||s.flags>15||
         !Array.isArray(s.ram)||s.ram.length!==16)return false;
      for(const v of s.ram)if(!Number.isInteger(v)||v<0||v>15)return false;
    }
    return true;
  }
  function compile(devices,wires,policy="auto",options={}){
    const uses=options.uses===undefined?0:options.uses;
    if(!Number.isSafeInteger(uses)||uses<0)throw RangeError("uses");
    if(!["auto","project","whole","parts","legacy","dense","sparse"].includes(policy))throw RangeError("policy");
    const prior=["legacy","dense","sparse"].includes(policy),automatic=policy==="auto";
    const fallback=legacy.compile(devices,wires,prior&&policy!=="legacy"?policy:
      automatic||prior?"auto":"sparse");
    const n=devices.length,m=wires.length;
    const source=prior?null:structuredClone([devices,wires]);
    const pool=[],failed=[];
    const investment=8192*n+512*m;
    let paid=0,forecast=0,preference="";
    let layout,last=null,reason="",prices={},gap=Infinity,calls=0,builds=0,reuses=0;
    function lookup(states){
      if(!layout)layout=describe(...source);
      const hit=pool.find(p=>accepts(p.ir,states));
      if(hit){reuses++;return hit}
      for(const f of failed)if(states.every((s,i)=>s.pc%layout.units[i].period===f.pc[i]))throw new Reject(f.reason);
      try{
        const ir=reduce(trace(layout,states));
        const p={ir,variants:{},observed:{},runs:0};
        if(pool.length===4)pool.shift();
        pool.push(p);
        return p;
      }catch(e){
        if(e instanceof Reject&&["no synchronous return","combined period","path capacity","schedule capacity"].includes(e.message)){
          if(failed.length===16)failed.shift();
          failed.push({pc:states.map((s,i)=>s.pc%layout.units[i].period),reason:e.message});
        }
        throw e;
      }
    }
    function choose(plan,total){
      const {ir,observed,runs}=plan;
      if(ir.seen||ir.parts.length===1||policy==="whole")return "whole";
      if(!automatic||total>65536)return "parts";
      if(!observed.parts)return "parts";
      if(runs<4)return "parts";
      if(!observed.whole)return "whole";
      const cheaper=observed.parts<=observed.whole?"parts":"whole";
      return runs%32?cheaper:cheaper==="parts"?"whole":"parts";
    }
    function finish(q){
      if(q.hits.some(Boolean))gap=Number.isFinite(gap)?(gap+3*q.elapsed)/4:q.elapsed;
      else if(q.elapsed)gap=Math.max(gap,q.elapsed);
      return q;
    }
    function basic(states,limit,why){
      reason=why;
      const q=fallback.run(states,limit);
      const charge=q.work.steps+32*q.work.replays;
      paid=Math.min(investment,paid+charge);
      forecast=forecast?(forecast+3*charge)/4:charge;
      q.work.compiled=0;
      return finish(q);
    }
    function run(initial,limit){
      calls++;
      if(prior||!Number.isSafeInteger(limit)||limit<1||
        limit>Math.min(2**48,Math.floor(Number.MAX_SAFE_INTEGER/(2*n)))||!valid(initial,n))
        return basic(initial,limit,"direct request");
      if(automatic){
        const remaining=uses?Math.max(1,uses-calls+1):1;
        const long=limit>=2**20;
        if(limit<(pool.length?64:512)||gap<96&&calls%32&&limit<2**32)
          return basic(initial,limit,"short expected interval");
        if(!pool.length&&!(long&&(uses!==1||limit>=2**24))&&
           paid+forecast*remaining<investment&&limit<2**24)
          return basic(initial,limit,"charge prior work");
      }
      let plan,variant;
      try{
        plan=lookup(initial);
        last=plan;
        const total=Math.floor(limit/plan.ir.clocks);
        if(!total)return basic(initial,limit,"partial interval");
        const which=choose(plan,total);
        if(!plan.variants[which]){
          plan.variants[which]=lower(plan.ir,which);
          builds++;
        }
        variant=plan.variants[which];
      }catch(e){
        if(!(e instanceof Reject)&&!(e instanceof EvalError)&&!(e instanceof RangeError))throw e;
        last=null;
        return basic(initial,limit,e.message);
      }
      const {ir}=plan,{which,kernels}=variant;
      const states=initial.map(duplicate),counts=Array(m).fill(0);
      const work={compiled:0,folded:0,steps:0,replays:0,groups:kernels.length,
        switches:0,mode:"project",variant:which,probes:0};
      const total=Math.floor(limit/ir.clocks);
      let done=total;
      if(preference&&preference!==which)work.switches++;
      preference=which;
      const begin=performance.now();
      for(const kernel of kernels){
        const r=kernel(states,counts,total,work);
        if(r!==total){
          if(kernels.length!==1)throw Error("invalid trial");
          done=r;
          work.probes++;
        }
      }
      plan.runs++;
      const sample=Math.max(0.0001,performance.now()-begin)/Math.max(1,done);
      const p=plan.observed;
      p[which]=p[which]?p[which]*0.75+sample*0.25:sample;
      prices={...p};
      const elapsed=done*ir.clocks;
      reason="";
      if(elapsed===limit)return finish({states,hits:Array(n).fill(0n),elapsed,counts,work});
      const tail=fallback.run(states,Math.min(ir.clocks,limit-elapsed));
      if(done!==total&&!tail.hits.some(Boolean))throw Error("inconsistent first event");
      for(let i=0;i<m;i++)counts[i]+=tail.counts[i];
      work.steps=tail.work.steps;
      work.folded+=tail.work.folded;
      work.replays=tail.work.replays;
      work.switches+=tail.work.switches+1;
      return finish({states:tail.states,hits:tail.hits,elapsed:elapsed+tail.elapsed,counts,work});
    }
    function info(){
      const ir=last&&last.ir;
      const projection=ir?{clocks:ir.clocks,pcStrides:ir.pcStrides.slice(),groups:ir.parts.length,
        liveBits:ir.liveBits,constantBits:ir.constantBits,history:ir.history,
        scratchBits:4*(ir.writes.length-ir.live.size),key:Array.from(ir.live).sort((a,b)=>a-b),
        nodes:ir.nodes.length,signals:!!ir.seen,bytes:Object.values(last.variants).reduce((s,v)=>s+v.length,0)}:null;
      return {...fallback.info(),projection,reason,builds,reuses,prices:{...prices},calls,gap,paid,forecast,uses,investment};
    }
    return {run,info};
  }
  function emitC(devices,wires,states,whole=false){
    legacy.compile(devices,wires);
    if(!valid(states,devices.length))throw RangeError("states");
    const ir=reduce(trace(describe(devices,wires),states));
    const parts=ir.seen||whole?ir.whole:ir.parts;
    const code=['#include "projection.h"'];
    const guards=ir.guards.map(([i,j,v])=>operand(i*width+j,true)+"!="+v);
    ir.starts.forEach((v,i)=>{if(ir.periods[i]>1)guards.push("s["+i+"].pc%"+ir.periods[i]+"!="+v)});
    const signature="(Id4State *s,uint64_t *z,uint64_t n,Id4Projection *a)";
    let length=0;
    for(const [i,members] of parts.entries()){
      const body=emit(ir,members,true);
      length+=body.length;
      requireFit(length<=cap.words,"source size");
      code.push("static uint64_t block"+i+signature+"{",body,"}");
    }
    code.push("static bool id4_prefix(Id4State *s,size_t devices,uint64_t *z,size_t wires,uint64_t budget,Id4Projection *a){");
    const bound=Math.min(2**48,Math.floor(Number.MAX_SAFE_INTEGER/(2*ir.states)));
    code.push("if(!a||!s||(wires&&!z)||devices!="+ir.states+"||wires!="+wires.length+"||budget>UINT64_C("+bound+"))return false;");
    code.push("for(size_t i=0;i<devices;++i)if(s[i].flags>15)return false;");
    for(const check of guards)code.push("if("+check+")return false;");
    code.push("*a=(Id4Projection){.clocks="+ir.clocks+",.key_bits="+ir.liveBits+",.history="+ir.history+"};");
    code.push("for(size_t i=0;i<wires;++i)z[i]=0;");
    code.push("const uint64_t n=budget/"+ir.clocks+";");
    code.push("uint64_t t=block0(s,z,n,a);");
    for(let i=1;i<parts.length;i++)code.push("block"+i+"(s,z,n,a);");
    code.push("a->elapsed=t*"+ir.clocks+";","return true;","}");
    return code.join("\n")+"\n";
  }
  return {compile,emitC};
})();
if(typeof module!=="undefined")module.exports=Projection;
