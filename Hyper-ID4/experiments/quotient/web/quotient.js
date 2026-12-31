"use strict";
const Quotient=(()=>{
  const modules=typeof module!=="undefined";
  const previous=modules?require("../../context/web/context.js"):Context;
  const direct=modules?require("../../dispatch/web/compiler.js"):ID4;
  const stream=modules?require("./stream.js"):Stream;
  const chooser=modules?require("../../context/web/policy.js"):Policy;
  const maxClock=2**48,maxRounds=2**40,block=256;
  class Refusal extends Error{}
  const reject=message=>{throw new Refusal(message)};
  function range(x,max){
    if(!Number.isSafeInteger(x)||x<0||x>max)throw RangeError("integer outside range");
    return x;
  }
  function copy(list,max,transform=x=>x){
    if(!Array.isArray(list)||list.length>max)throw TypeError("invalid list");
    const result=[];
    for(let i=0;i<list.length;i++){
      if(!(i in list))throw TypeError("missing value");
      result.push(transform(list[i]));
    }
    return result;
  }
  function records(devices,wires){
    const watch=w=>{
      const t={};
      const fields=["op","pc","regs","flags","ram"];
      for(const k of Object.keys(w))if(!fields.includes(k))throw TypeError("unknown watch field");
      for(const k of fields){
        const v=w[k];
        if(v!==undefined)t[k]=k==="ram"?copy(v,256,x=>copy(x,3)):copy(v,2);
      }
      return t;
    };
    const dev=copy(devices,65536,d=>({rom:copy(d.rom,256),publish:d.publish,watches:copy(d.watches,64,watch)}));
    const links=copy(wires,1048576,w=>({source:w.source,target:w.target,trigger:w.trigger,mode:w.mode,
      field:w.field,index:w.index,digit:w.digit,scale:w.scale,bias:w.bias}));
    return [dev,links];
  }
  function one(states){
    if(!Array.isArray(states)||states.length!==1)throw TypeError("one state required");
    const s=states[0],ram=copy(s.ram,16,v=>range(v,15));
    if(ram.length!==16)throw TypeError("RAM");
    return {pc:range(s.pc,255),regs:range(s.regs,65535),flags:range(s.flags,15),ram};
  }
  function prepare(devices,wires){
    if(devices.length!==1)reject("multiple devices");
    if(wires.length>512)reject("wire table budget");
    const {rom,watches,publish}=devices[0],bytes=new Uint8Array(block);
    bytes.set(rom);
    const selected=wires.reduce((a,w)=>a|w.trigger,publish);
    const tests=watches.map((w,i)=>({bit:1n<<BigInt(i),om:w.op?.[0]||0,ov:w.op?.[1]||0,
      pm:w.pc?.[0]||0,pv:w.pc?.[1]||0,rm:w.regs?.[0]||0,rv:w.regs?.[1]||0,
      fm:w.flags?.[0]||0,fv:w.flags?.[1]||0,ram:w.ram||[]})).filter(w=>w.bit&selected);
    let period=block;
    if(!tests.some(w=>w.pm)&&!wires.some(w=>w.field==="pc")){
      for(let p=1;p<block;p*=2)if(bytes.every((b,i)=>b===bytes[i%p])){period=p;break}
    }
    const checks=Array.from(bytes,op=>tests.filter(t=>!((op^t.ov)&t.om)));
    return {bytes,checks,wires,publish,mask:period-1};
  }

  const symbols=Array.from({length:16},(_,i)=>i);
  const pop=m=>{let n=0;for(;m;m&=m-1)n++;return n};
  const full=65535;
  class Split{
    constructor(digit,groups){this.digit=digit;this.groups=groups}
  }
  function demand(mem,i,f=x=>x){
    const row=mem.cells[i];
    if(row===null)reject("unowned RAM observation");
    if(!Array.isArray(row))return f(row);
    const pieces=new Map();
    for(let bits=mem.mask[i];bits;bits&=bits-1){
      const one=bits&-bits,key=f(row[31-Math.clz32(one)]);
      pieces.set(key,(pieces.get(key)||0)|one);
    }
    if(pieces.size!==1)throw new Split(i,[...pieces.values()]);
    return pieces.keys().next().value;
  }
  function assign(mem,i,value){
    if(!mem.mask[i])reject("unowned RAM write");
    mem.cells[i]=value;
  }
  const at=(x,i)=>Array.isArray(x)?x[i]:x;
  function zip(a,b,combine){
    if(!Array.isArray(a)&&!Array.isArray(b))return combine(a,b);
    return symbols.map(i=>combine(at(a,i),at(b,i)));
  }
  const add=(a,b)=>(a+b)&15;
  const xor=(a,b)=>a^b;
  function observe(board,pc,after,regs,regKnown,flags,known,mem,counts){
    let fired=0n;
    next:for(const w of board.checks[pc]){
      if(((after^w.pv)&w.pm)||((regs^w.rv)&w.rm&regKnown)||((flags^w.fv)&w.fm&known))continue;
      if((w.rm&~regKnown)||(w.fm&~known))reject("incoming scratch observation");
      for(const [i,m,v] of w.ram)if(m&&!demand(mem,i,a=>!((a^v)&m)))continue next;
      fired|=w.bit;
    }
    if(!fired)return false;
    const changes=new Map();
    for(let j=board.wires.length-1;j>=0;j--){
      const w=board.wires[j];
      if(!(fired&w.trigger))continue;
      counts[j]++;
      if(w.mode!=="set"&&!((w.scale|w.bias)&15))continue;
      const x=w.digit;
      if(!mem.mask[x])reject("unowned wire destination");
      if(!changes.has(x))changes.set(x,[null,0,0]);
      const c=changes.get(x);
      if(w.mode==="set"&&c[0]!==null)continue;
      const project=v=>(v*w.scale+w.bias)&15;
      let y=project(0);
      if(w.scale&15){
        if(w.field==="reg"){
          if(!w.index&&!(regKnown&15))reject("incoming register payload");
          y=project((regs>>>(4*w.index))&15);
        }else if(w.field==="flags"){
          if(known!==15)reject("incoming flag payload");
          y=project(flags);
        }else if(w.field==="ram"){
          if(w.index===x&&Array.isArray(mem.cells[x]))y=mem.cells[x].map(project);
          else y=demand(mem,w.index,project);
        }
        else y=project((after>>>(4*w.index))&15);
      }
      if(w.mode==="set")c[0]=y;
      else if(w.mode==="xor")c[1]=zip(c[1],y,xor);
      else c[2]=zip(c[2],y,add);
    }
    for(const [x,[base,bits,delta]] of changes){
      assign(mem,x,zip(zip(base??mem.cells[x],bits,xor),delta,add));
    }
    return !!(fired&board.publish);
  }
  function firstDigit(board,pc){
    for(let t=0;t<block;t++){
      const op=board.bytes[pc],k=op>>4;
      if(k===11)return op&15;
      if(k>=12&&k<15)reject("ambiguous first access");
      pc=(pc+(k===15?((op&15)^8)-8:1))&255;
    }
    reject("no local input");
  }
  function trace(board,entry,start,domain,constants,ram){
    let pc=start,r=constants,valid=65520,f=0,known=0,hit=false;
    const counts=Array(board.wires.length).fill(0);
    for(let t=1;t<=block;t++){
      const before=pc,op=board.bytes[pc],k=op>>4,x=op&15;
      const a=x>>2,b=x&3;
      const read=i=>{
        if(!(valid&(15<<(4*i))))reject("incoming register dependency");
        return (r>>>(4*i))&15;
      };
      const write=(i,value)=>{
        r=(r&~(15<<(4*i)))|((value&15)<<(4*i));
        valid|=15<<(4*i);
      };
      const result=(i,v)=>{
        v&=15;
        write(i,v);
        f=(f&10)|(v===0?1:0)|(v>=8?4:0);
        known|=5;
      };
      pc=(pc+1)&255;
      if(k===1||k===2){
        const lhs=read(a),rhs=read(b),sign=k===1?1:-1;
        const total=lhs+sign*rhs;
        const signed=((lhs^8)-8)+sign*((rhs^8)-8);
        f=2*Number(k===1?total>=16:total>=0)+8*Number(signed< -8||signed>7);
        known=15;
        result(a,total);
      }else if(k===3)result(a,read(a)&read(b));
      else if(k===4)result(a,read(a)|read(b));
      else if(k===5)result(a,read(a)^read(b));
      else if(k===6)result(a,15^read(a));
      else if(k===7||k===8){
        const v=read(a);
        f=(f&8)|2*(k===7?v>>3:v&1);
        known|=2;
        result(a,k===7?v<<1:v>>1);
      }else if(k===9)write(0,x);
      else if(k===10)write(a,read(b));

      else if(k===11)result(0,demand(ram,x));
      else if(k===12){
        assign(ram,x,read(0));
      }else if(k>=13){
        const bit=k===13?1:k===14?2:0;
        if(bit&&!(known&bit))reject("incoming flag dependency");
        if(!bit||(f&bit))pc=(before+(x^8)-8)&255;
      }

      if(board.checks[before].length&&observe(board,before,pc,r,valid,f,known,ram,counts))hit=true;
      const next=board.bytes[pc],back=!((pc^entry)&board.mask);
      if(back||((next>>4)===11&&!(domain&(1<<(next&15))))){
        if((r&65520)!==constants||valid!==65535)reject("unrestored parameters");
        return {more:!back,cost:t,reg:r&15,flags:f,keep:15^known,counts,hit,
          delta:(pc-start)&255,exit:pc};
      }
    }
    reject("stage exceeds return bound");
  }
  function tables(board,entry,regs){
    const stages=[],details=[];
    const wires=board.wires.length;
    let pc=entry,domains=Array(16).fill(0),owned=0,rows=0,branches=0,peak=1n,classes=0;
    for(;;){
      const digit=firstDigit(board,pc);
      if(owned&(1<<digit))reject("repeated stage owner");
      let product=1n;
      for(const mask of domains)if(mask)product*=BigInt(pop(mask));
      if(product>peak)peak=product;
      domains[digit]=full;
      owned|=1<<digit;
      const next=Array(16).fill(0),leaves=new Map(),roots=[],local=[];
      const stage={digit,pc,domains,product,rows:0,branches:0,independent:0};
      let exit=null;
      function prove(u,mask){
        const cells=mask.map((m,i)=>i===digit?u:m?symbols:null);
        let r;
        try{r=trace(board,entry,pc,owned,regs,{mask,cells})}
        catch(e){
          if(!(e instanceof Split))throw e;
          if(++branches>4096)reject("decision budget");
          stage.branches++;
          const children=Array(16).fill(null);
          let covered=0,only=null,equal=true;
          for(const group of e.groups){
            if((covered&group)||!group||group===mask[e.digit])throw Error("invalid refinement");
            covered|=group;
            const finer=mask.slice();
            finer[e.digit]=group;
            const child=prove(u,finer);
            if(only&&child!==only)equal=false;
            only=child;
            for(let x=0;x<16;x++)if(group&(1<<x))children[x]=child;
          }
          if(covered!==mask[e.digit])throw Error("incomplete partition");
          return equal?only:{test:e.digit,children};
        }
        if(++rows>4096||rows*wires>524288)reject("proof row budget");
        stage.rows++;
        r.next=cells[digit];
        r.maps=[];
        if(Array.isArray(r.next))throw Error("symbolic owner");
        if(r.more){
          if(exit===null)exit=r.exit;
          if((exit^r.exit)&board.mask)reject("multiple successor sites");
        }
        for(let j=0;j<16;j++){
          if(!mask[j])continue;
          const map=cells[j];
          if(j!==digit&&(!Array.isArray(map)||map.some((a,b)=>a!==b)))r.maps.push([j,map]);
          if(r.more){
            if(Array.isArray(map)){
              for(let v=0;v<16;v++)if(mask[j]&(1<<v))next[j]|=1<<map[v];
            }else next[j]|=1<<map;
          }
        }
        const key=JSON.stringify(r);
        if(!leaves.has(key))leaves.set(key,r);
        return leaves.get(key);
      }
      for(let u=0;u<16;u++){
        const r=prove(u,domains);
        roots.push(r);
        if(!r.children&&!r.hit&&!r.maps.length){
          local.push(r);
          stage.independent++;
        }else local.push({next:u,more:false,hit:true,cost:1,delta:0,keep:15,flags:0,counts:[]});
      }
      stage.classes=leaves.size;
      classes+=leaves.size;
      details.push(stage);
      stages.push({digit,domains,rows:local,roots,profiles:[],outcomes:[...leaves.values()]});
      if(exit===null)break;
      pc=exit;
      domains=next;
    }
    let min=0,max=0;
    for(let i=stages.length-1;i>=0;i--){
      const paths=stages[i].outcomes;
      min=Math.min(...paths.map(r=>r.cost+(r.more?min:0)));
      max=Math.max(...paths.map(r=>r.cost+(r.more?max:0)));
    }
    if(max>block)reject("unbounded return");
    const cert={method:"quotient",entry,regs,min,max,phase:board.mask,peak,rows,branches,classes,stages:details};
    return {entry,regs,stages,wires,cert};
  }
  function diagram(image){
    const actions=image.stages.map(st=>{
      const ids=new Map(st.outcomes.map((r,i)=>[r,i]));
      const decisions=[];
      function node(x){
        if(!x)return null;
        if(ids.has(x))return ids.get(x);
        const children=x.children.map(node);
        const id=-1-decisions.length;
        ids.set(x,id);
        decisions.push({test:x.test,children});
        return id;
      }
      return {roots:st.roots.map(node),decisions,leaves:st.outcomes};
    });
    return structuredClone({...image.cert,actions});
  }
  function resolve(st,ram){
    let row=st.roots[ram[st.digit]];
    while(row.children){
      row=row.children[ram[row.test]];
      if(!row)throw Error("outside certified input");
    }
    return row;
  }
  function interact(image,state){
    const counts=Array(image.wires).fill(0n),ram=state.ram.slice();
    let cost=0n,pc=state.pc,flags=state.flags;
    for(const st of image.stages){
      const row=resolve(st,ram);
      if(row.hit)return null;
      for(const [j,map] of row.maps)ram[j]=Array.isArray(map)?map[ram[j]]:map;
      ram[st.digit]=row.next;
      cost+=BigInt(row.cost);
      pc=(pc+row.delta)&255;
      flags=(flags&row.keep)|row.flags;
      for(let j=0;j<counts.length;j++)counts[j]+=BigInt(row.counts[j]);
      if(!row.more)return {state:{pc,regs:image.regs|row.reg,flags,ram},cost,counts};
    }
    throw Error("unterminated interaction");
  }
  const signature=s=>[s.pc,s.regs,s.flags,...s.ram].join(",");
  function index(image,s){
    const start={state:s,rounds:0n,clocks:0n,counts:Array(image.wires).fill(0n)};
    const points=[start],seen=new Map([[signature(s),0]]);
    let tail=null,origin=null,end=start,extensions=0;
    function extend(){
      if(extensions>=4096||image.wires*(extensions+1)>1048576)reject("interaction index budget");
      const m=stream.prepareQuery(image,end.state);
      extensions++;
      if(m.stop===null){tail="independent";return}
      const n=m.stop-1n;
      const prefix=m.evaluate(n,true);
      const event=interact(image,prefix.states[0]);
      if(!event){tail="public";return}
      const counts=end.counts.map((v,j)=>v+prefix.counts[j]+event.counts[j]);
      end={state:event.state,rounds:end.rounds+n+1n,clocks:end.clocks+prefix.elapsed+event.cost,counts};
      const key=signature(end.state);
      if(seen.has(key)){
        tail="cycle";origin=points[seen.get(key)];
      }else{
        seen.set(key,points.length);
        points.push(end);
      }
    }
    function ask(t,round,unit,scalar){
      const weight=round?"rounds":"clocks";
      const before=extensions;
      while(t>end[weight]&&!tail)extend();
      let copies=0n,budget=t;
      if(origin&&t>=origin[weight]){
        const period=end[weight]-origin[weight];
        copies=(t-origin[weight])/period;
        budget-=copies*period;
      }
      let left=0,right=points.length,comparisons=0;
      while(left+1<right){
        const mid=(left+right)>>1;
        comparisons++;
        if(points[mid][weight]<=budget)left=mid;
        else right=mid;
      }
      const base=points[left];
      const add=(value,last,first)=>copies?value+copies*(last-first):value;
      let elapsed=add(base.clocks,end.clocks,origin?.clocks),rounds=add(base.rounds,end.rounds,origin?.rounds);
      let state={...base.state,ram:base.state.ram.slice()},counts=base.counts.map((v,j)=>add(v,end.counts[j],origin?.counts[j]));
      let hits=[0n],steps=0n,partial=0n,probes=0;
      const extra=budget-base[weight];
      if(extra){
        const m=stream.prepareQuery(image,state);
        const inv=round?null:m.invert(extra);
        probes=inv?.probes||0;
        const n=round?(m.stop===null||extra<m.stop?extra:m.stop-1n):inv.rounds;
        const q=m.evaluate(n,true);
        state=q.states[0];
        elapsed+=q.elapsed;rounds+=n;
        counts=counts.map((v,j)=>v+q.counts[j]);
        const rem=t-(round?rounds:elapsed);
        if(rem){
          const cap=BigInt(image.cert.max);
          const r=scalar(state,Number(round||rem>cap?cap:rem));
          steps=BigInt(r.elapsed);elapsed+=steps;
          hits=r.hits;state=r.states[0];
          counts=counts.map((v,j)=>v+BigInt(r.counts[j]));
          if(!((state.pc^image.entry)&image.cert.phase))rounds++;
          else partial=steps;
        }
      }
      if(!hits[0]&&(round?rounds:elapsed)!==t)throw Error("incomplete answer");
      const work={mode:"quotient",method:"quotient",rounds:unit(rounds),steps:unit(steps),partial:unit(partial),
        folded:unit(elapsed-steps),compiled:unit(0n),skips:unit(copies),rows:image.cert.rows,branches:image.cert.branches,
        intervals:extensions,built:extensions-before,tail,comparisons,probes,cuts:0,replays:0,groups:1,switches:0};
      return {states:[state],elapsed:unit(elapsed),hits,counts:counts.map(unit),work};
    }
    function info(){
      return {intervals:extensions,tail,points:points.length,cycle:origin?{
        start:origin.rounds,rounds:end.rounds-origin.rounds,clocks:end.clocks-origin.clocks}:null};
    }
    return {ask,info};
  }
  function compile(devices,wires,policy="auto",options={}){
    if(!["auto","compiled","quotient"].includes(policy))return previous.compile(devices,wires,policy,options);
    const [d,w]=records(devices,wires),dense=direct.compile(d,w,"dense");
    const uses=options.uses===undefined?0:range(options.uses,Number.MAX_SAFE_INTEGER);
    let board,reason="",old,measured,ranked,current=null,builds=0,reuses=0,requests=0;
    const legacy=()=>old??=previous.compile(d,w,"auto",{uses});
    try{board=prepare(d,w)}catch(e){if(!(e instanceof Refusal))throw e;reason=e.message}
    const picker=board?chooser.create(board,uses):null;
    const banks=new Map(),key=s=>65536*s.pc+(s.regs&65520);
    function lookup(s){
      if(!board)reject(reason);
      const k=key(s);
      if(!banks.has(k)){
        builds++;
        if(banks.size>=2)banks.delete(banks.keys().next().value);
        try{banks.set(k,tables(board,s.pc,s.regs&65520))}
        catch(e){
          if(!(e instanceof Refusal))throw e;
          banks.set(k,{error:e.message});
        }
      }else reuses++;
      current=banks.get(k);
      reason=current.error||"";
      if(reason)reject(reason);
      return current;
    }
    function certificate(states){
      const s=one(states);
      return structuredClone(lookup(s).cert);
    }
    function query(states,n,round,wide){
      if(wide){
        if(typeof n!=="bigint"||n<0n)throw RangeError("nonnegative BigInt required");
      }else range(n,round?maxRounds:maxClock);
      const method=(round?"measure":"run")+(wide?"Big":"");
      const s=board?one(states):null;
      const fallback=()=>{
        if(policy==="quotient")reject(reason);
        try{
          const r=legacy()[method](s?[s]:states,n);
          r.work.quotientRefusal=reason;
          return r;
        }catch(e){if(e instanceof previous.Refusal)reject(reason);throw e}
      };
      requests++;
      if(!board)return fallback();
      const k=key(s);
      const decision=policy==="auto"&&!wide?picker.decide(s,k,n,round,banks.has(k)):null;
      let q;
      if(decision?.decision==="dense"){
        q=round?(measured??=previous.compile(d,w,"dense")).measure([s],n):dense.run([s],n);
        q.work.compiled=0;
      }
      else{
        try{
          const image=lookup(s),id=signature(s);
          if(policy==="auto"&&image.cert.peak===1n&&image.direct===undefined){
            ranked??=previous.compile(d,w,"compiled");
            try{image.direct=ranked.certificate([s]).method==="rank"}
            catch(e){if(!(e instanceof previous.Refusal))throw e;image.direct=false}
          }
          if(image.direct)q=ranked[method]([s],n);
          else{
            if(image.seed!==id){
              image.index=index(image,s);
              image.seed=id;
            }
            q=image.index.ask(BigInt(n),round,wide?x=>x:Number,(state,m)=>dense.run([state],m));
          }
        }catch(e){
          if(!(e instanceof Refusal))throw e;
          reason=e.message;
          q=fallback();
        }
      }
      if(decision){
        picker.record(k,n,round,q,decision);
        q.work.quotientPlan={...decision,route:q.work.mode};
      }
      return q;
    }
    function info(){
      const c=current?.cert;
      return {policy,reason,requests,builds,reuses,method:c?.method,peak:c?.peak,rows:c?.rows||0,
        classes:c?.classes||0,branches:c?.branches||0,stages:c?.stages.length||0,intervals:0,...current?.index?.info()};
    }
    return {run:(s,n)=>query(s,n,false,false),runBig:(s,n)=>query(s,n,false,true),
      measure:(s,n)=>query(s,n,true,false),measureBig:(s,n)=>query(s,n,true,true),certificate,diagram:s=>diagram(lookup(one(s))),info};
  }
  return {compile,Refusal};
})();
if(typeof module!=="undefined")module.exports=Quotient;
