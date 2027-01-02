"use strict";
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const hash=x=>createHash("sha256").update(JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v)).digest("hex");
const sum=a=>a.reduce((x,y)=>x+y,0);
const gcd=(a,b)=>b?gcd(b,a%b):a;
const span=a=>sum(a.map(r=>r.delay));
const one=(n,i)=>list(n,j=>+(j===i));
const eye=n=>list(n,j=>one(n,j));
const dot=(r,x)=>r.reduce((s,a,j)=>s+a*x[j],0)&15;
const apply=(A,x)=>A.map(r=>dot(r,x));
const product=(A,B)=>A.map(r=>list(B[0].length,j=>r.reduce((s,a,k)=>s+a*B[k][j],0)&15));
const view=({state,hit})=>({state,hit});

function generate(key,index,scaled=false){
  let serial=0;
  const pick=n=>createHash("sha256").update(["signal",key,index,serial++].join("|")).digest().readUInt32BE(0)%n;
  const take=a=>a.splice(pick(a.length),1)[0];
  const odd=()=>1+2*pick(8);
  const split=(n,total)=>{
    const a=Array(n).fill(1);
    for(let i=n;i<total;i++)a[pick(n)]++;
    return a;
  };
  const extreme=index>=24;
  const m=index<16||extreme?1:2+pick(3);
  const D=extreme?850000000+pick(100000000):index<8?1:m===1?2+pick(6):m+1+pick(10-m);
  const size=5+index%2,blocks=list(size,i=>({h:1+(i+index)%3,n:i===0||pick(3)?2:1}));
  const width=sum(blocks.map(b=>b.n)),pool=list(width,j=>j);
  for(const b of blocks)b.digits=list(b.n,()=>take(pool));
  const tied=index%4<2,singular=index>=18&&!extreme;
  const rows=(extreme?[D]:split(m,D)).map((delay,q)=>{
    const matrix=Array(width);
    for(const [i,b] of blocks.entries())for(const [j,d] of b.digits.entries()){
      matrix[d]=list(width,()=>odd()*(1<<b.h)&15);
      for(const [k,e] of b.digits.entries()){
        const parity=b.n===1?1:singular&&i===0?+(j===0&&k===1):+(j!==k);
        matrix[d][e]=2*pick(8)+parity;
      }
      matrix[d].push(pick(16));
    }
    return {matrix,delay,next:(q+1)%m,emit:!q||!!pick(2)};
  });
  const nodes=[{width,rows,kind:"machine"}],wires=[];
  const counter=()=>{
    const pulses=(1n<<BigInt(70+pick(151)))+BigInt(pick(50000));
    return {pulses,rounds:pulses+BigInt(100+pick(10000))};
  };
  const q=pick(m);
  const parts=[{q,age:tied?rows[q].delay-1:pick(rows[q].delay),x:list(width,()=>pick(16)),...counter()}];
  const lengths=[17,19,23,29,31,37,41,43],strides=[307,311,313,317,331,337,347,349,353,359,367,373,379,383,389,397];
  let joint=BigInt(D);
  for(const [i,{h,digits}] of blocks.entries()){
    if(extreme){
      const every=3+pick(5),d=scaled?97:D;
      const delay=i%2?Math.floor(d/every)+1+pick(2):Math.floor((d-1)/every)-pick(2);
      const pulses=counter();
      const src={q:0,x:[],age:tied?delay-1:pick(delay),...pulses};
      nodes.push({width:0,rows:[{next:0,delay,matrix:[],emit:true}],kind:"machine"});
      parts.push(src);
      const phase=tied?every-1-Number(src.pulses%BigInt(every)):pick(every);
      const half=1<<(h-1),value=half+pick(half)+8*pick(2);
      wires.push({from:i+1,to:0,every,phase,event:"pulse",action:{digit:digits[0],value,op:"xor"}});
      if(scaled){
        nodes[0].rows[0].delay=d;
        parts[0].age=tied?d-1:parts[0].age%d;
        if(!i)joint=BigInt(d);
      }
      const B=BigInt(delay*every);
      joint=joint/gcd(joint,B)*B;
      continue;
    }
    const n=2+pick(3),length=take(lengths),every=take(strides),q=pick(n);
    const rows=split(n,length).map((delay,j)=>({next:(j+1)%n,delay,matrix:[],emit:j===q||!!(i%2)&&j===(q+1)%n}));
    const src={q,x:[],age:tied?rows[q].delay-1:pick(rows[q].delay),...counter()};
    nodes.push({width:0,rows,kind:"machine"});
    parts.push(src);
    const phase=tied?every-1-Number(src.pulses%BigInt(every)):pick(every);
    const half=1<<(h-1),value=half+pick(half)+8*pick(2);
    wires.push({from:i+1,to:0,every,phase,event:"pulse",action:{digit:digits[0],value,op:"xor"}});
    joint*=BigInt(length*every);
  }
  const start={parts,t:(1n<<143n)+BigInt(pick(10000)),clocks:33n,calls:11n,
    counts:wires.map(()=>BigInt(pick(8000)))};
  return {spec:{nodes,wires},start,blocks,tied,singular,joint,extreme};
}

function clock(node,s){
  const rows=list(node.rows.length,j=>node.rows[(j+s.q)%node.rows.length]),period=span(rows);
  let end=0;
  const schedule=rows.map(r=>end+=r.delay);
  const pulse=schedule.filter((t,i)=>rows[i].emit);
  const D=BigInt(period),m=BigInt(rows.length),e=BigInt(pulse.length);
  function at(t){
    const total=t+BigInt(s.age),laps=total/D,r=Number(total%D);
    const j=schedule.filter(x=>x<=r).length;
    return {q:(s.q+j)%rows.length,age:r-(schedule[j-1]??0),laps,j,rounds:laps*m+BigInt(j),
      pulses:laps*e+BigInt(pulse.filter(x=>x<=r).length)};
  }
  function deliveries(B,w){
    const d=BigInt(w.every),k=Number(d-(s.pulses+BigInt(w.phase))%d)-1;
    const times=[];
    for(let j=k;;j+=w.every){
      const t=Math.floor(j/pulse.length)*period+pulse[j%pulse.length]-s.age;
      if(t>B)return times;
      times.push(t);
    }
  }
  return {at,rows,period,deliveries,first:BigInt(pulse[0]-s.age)};
}

function corrections(g,home,source,w,b){
  const {digits,h}=b,radix=1<<h,bound=radix**digits.length;
  const number=x=>x.reduceRight((a,v)=>a*radix+v%radix,0);
  const rows=home.rows;
  const next=list(bound*rows.length,k=>{
    const j=Math.floor(k/bound),x=digits.map((_,i)=>Math.floor(k/radix**i)%radix);
    const y=digits.map(d=>{
      const a=rows[j].matrix[d];
      return digits.reduce((z,e,i)=>z+a[e]*x[i],a.at(-1));
    });
    return (j+1)%rows.length*bound+number(y);
  });
  const period=source.period*w.every,B=period/gcd(period,home.period)*home.period;
  const steps=Number(home.at(BigInt(B)).rounds),jumps=[next];
  for(let n=2;n<=steps;n*=2){
    const a=jumps.at(-1);
    jumps.push(a.map(v=>a[v]));
  }
  function move(z,n){
    for(let j=0;n;n>>>=1,j++)if(n&1)z=jumps[j][z];
    return z;
  }
  const events=source.deliveries(B,w).map(t=>({t,rounds:Number(home.at(BigInt(t)).rounds)}));
  const seen=new Map(),windows=[];
  let z=number(digits.map(d=>g.start.parts[0].x[d]));
  while(!seen.has(z)){
    assert(z>=0&&z<bound);
    seen.set(z,windows.length);
    let last=0;
    const records=[];
    for(const {t,rounds} of events){
      z=move(z,rounds-last);
      const x=z%radix,inc=((x^w.action.value)-x)&15;
      records.push({first:BigInt(B*windows.length+t),inc,digit:digits[0]});
      z+=((x+inc)%radix)-x;
      last=rounds;
    }
    z=move(z,steps-last);
    windows.push(records);
  }
  const head=seen.get(z),stride=BigInt(B*(windows.length-head));
  return windows.flatMap((a,i)=>a.map(v=>({...v,stride:i<head?0n:stride})));
}

function vector(){return Array(16).fill(0)}
function rotate(out,x,shift,times=1){
  for(let j=0;j<16;j++)out[(j+shift)&15]=(out[(j+shift)&15]+times*x[j])&15;
}
function orbit(z,n,step,shift){
  const bins=vector(),seen=new Map(),parts=[];
  while(BigInt(parts.length)<n&&!seen.has(z)){
    seen.set(z,parts.length);
    const result=step(z);
    parts.push(result);
    z=result.z;
  }
  for(const [j,p] of parts.entries())rotate(bins,p.bins,j*shift);
  if(BigInt(parts.length)<n){
    const a=seen.get(z),m=parts.length-a,len=n-BigInt(a),reps=len/BigInt(m),rem=Number(len%BigInt(m));
    const cycle=vector();
    for(let j=0;j<m;j++)rotate(cycle,parts[a+j].bins,j*shift);
    for(let j=1;j<=16&&BigInt(j)<reps;j++){
      const count=Number((reps+15n-BigInt(j))/16n%16n);
      rotate(bins,cycle,(a+j*m)*shift,count);
    }
    const start=a+Number(reps%16n)*m;
    for(let j=0;j<rem;j++)rotate(bins,parts[a+j].bins,(start+j)*shift);
    if(rem)z=parts[a+rem-1].z;
  }
  return {z,bins};
}
function extremeBins(g,t,w,b){
  const {nodes}=g.spec,{parts}=g.start;
  const row=nodes[0].rows[0],D=row.delay,R=1<<b.h;
  const d=nodes[w.from].rows[0].delay,B=d*w.every,delta=B-D;
  assert(delta&&Math.abs(delta)<=14);
  const a=parts[w.from];
  const first=d*(w.every-Number((a.pulses+BigInt(w.phase))%BigInt(w.every)))-a.age;
  const offset=parts[0].age+first;
  const base=vector();
  if(t<BigInt(first))return base;
  const next=(z,gap)=>{
    let x=b.digits.map((_,i)=>Math.floor(z/R**i)%R);
    for(let k=0;k<gap;k++)x=b.digits.map(r=>{
      const m=row.matrix[r];
      return b.digits.reduce((s,j,i)=>s+m[j]*x[i],m.at(-1))%R;
    });
    const inc=((x[0]^w.action.value)-x[0])&15;
    x[0]=(x[0]+inc)%R;
    return {z:x.reduceRight((a,v)=>a*R+v,0),inc};
  };
  const regular=z=>{
    const result=next(z,1),bins=vector();
    bins[0]=result.inc;
    return {z:result.z,bins};
  };
  function chunk(z,count){
    const bins=vector();
    let j=1,prev=Math.floor(offset/D);
    while(j<=count){
      const s=offset+delta*j,q=Math.floor(s/D),r=s-q*D,u=j+q;
      const max=delta>0?Math.ceil((D-r)/delta):Math.floor(r/(-delta))+1;
      const take=Math.min(count-j+1,max);
      const head=next(z,u-prev);
      bins[u&15]=(bins[u&15]+head.inc)&15;
      const rest=orbit(head.z,BigInt(take-1),regular,1);
      rotate(bins,rest.bins,u+1);
      z=rest.z;
      prev=u+take-1;
      j+=take;
    }
    return {z,bins};
  }
  const init=b.digits.reduceRight((a,d)=>a*R+parts[0].x[d]%R,0);
  const firstRows=Math.floor(offset/D),event=next(init,firstRows);
  base[firstRows&15]=event.inc;
  const n=(t-BigInt(first))/BigInt(B),chunks=n/BigInt(D);
  const all=orbit(event.z,chunks,z=>chunk(z,D),B%16);
  rotate(base,all.bins,0);
  const tail=chunk(all.z,Number(n%BigInt(D)));
  rotate(base,tail.bins,Number(chunks%16n)*B);
  return base;
}

function pulseResponse(g){
  const clocks=g.spec.nodes.map((u,k)=>clock(u,g.start.parts[k]));
  const home=clocks[0],D=BigInt(home.period),rows=home.rows,m=rows.length;
  const w=g.spec.nodes[0].width,unit=eye(w+1);
  const maps=rows.map(r=>r.matrix.concat([unit[w]]));
  const range=(a,b)=>maps.slice(a,b).reduce((P,A)=>product(A,P),unit);
  const C=range(0,m),powers=[unit];
  for(let i=0;i<40;i++)powers.push(product(C,powers.at(-1)));
  assert.deepEqual(powers[40],powers[8]);
  const linear=A=>A.slice(0,w).map(r=>r.slice(0,w));
  assert.deepEqual(linear(powers[24]),linear(powers[8]));
  const suffix=rows.map((_,i)=>range(i,m));
  if(g.extreme)assert.deepEqual(linear(powers[16]),eye(w));
  const streams=g.extreme?[]:g.spec.wires.flatMap((wire,i)=>corrections(g,home,clocks[wire.from],wire,g.blocks[i]));
  function payload(t){
    const {laps:N,j}=home.at(t);
    const phase=N<8n?Number(N):8+Number((N-8n)%32n);
    const x=apply(powers[phase],g.start.parts[0].x.concat(1));
    if(g.extreme){
      for(const [i,wire] of g.spec.wires.entries()){
        const bins=extremeBins(g,t,wire,g.blocks[i]);
        for(const [r,value] of bins.entries()){
          const A=powers[(Number(N%16n)-r)&15];
          for(let j=0;j<w;j++)x[j]=(x[j]+value*A[j][wire.action.digit])&15;
        }
      }
      return x.slice(0,w);
    }
    const bins=list(m,()=>list(24,()=>Array(w+1).fill(0))),tail=list(m,()=>Array(w+1).fill(0));
    for(const {first,inc,digit,stride} of streams){
      if(t<first)continue;
      const {laps:q,j:r}=home.at(first);
      let n=stride?(t-first)/stride+1n:1n;
      const step=stride/D,a=N-1n-q;
      while(n){
        const k=a-step*(n-1n);
        if(k>=8n)break;
        const z=k<0n?tail[r]:bins[r][Number(k)];
        z[digit]+=inc;
        n--;
      }
      for(let l=0n;l<16n&&l<n;l++){
        const k=8+Number((a-step*l-8n)%16n);
        bins[r][k][digit]+=Number(((n+15n-l)/16n)%16n)*inc;
      }
    }
    function accumulate(y,v){
      for(let k=0;k<w;k++)y[k]=(y[k]+v[k])&15;
    }
    for(let r=0;r<m;r++)for(let k=0;k<24;k++){
      const bin=bins[r][k];
      if(bin.some(Boolean))accumulate(x,apply(powers[k],apply(suffix[r],bin)));
    }
    const y=apply(range(0,j),x);
    for(let r=0;r<=j;r++)if(tail[r].some(Boolean))accumulate(y,apply(range(r,j),tail[r]));
    return y.slice(0,w);
  }
  return {payload,clocks};
}

function oracle(g,dt,watch){
  const {payload,clocks}=pulseResponse(g);
  const state=structuredClone(g.start);
  const stop=watch?clocks[watch.node].first:undefined;
  const t=stop!==undefined&&stop<=dt?stop:dt;
  state.t+=t;
  const hit=watch&&stop<=dt?{...watch,t:state.t,lanes:[]}:null;
  const paths=clocks.map(c=>c.at(t));
  for(const [i,p] of state.parts.entries()){
    const {q,age,rounds,pulses}=paths[i];
    p.q=q;p.age=age;p.rounds+=rounds;p.pulses+=pulses;
  }
  state.parts[0].x=payload(t);
  for(const [i,{from,every,phase}] of g.spec.wires.entries()){
    const d=BigInt(every),h=g.start.parts[from].pulses+BigInt(phase);
    state.counts[i]+=(paths[from].pulses+h)/d-h/d;
  }
  return {state,hit};
}
module.exports={generate,oracle};

function campaign(key){
  assert.match(key,/^[a-f0-9]{32}$/);
  const engines={Invariant:require("../../invariant/web/invariant.js"),Batch:require("../../invariant/batch/compose.js"),
    Concord:require("../web/concord.js")};
  const metrics=Object.fromEntries(Object.keys(engines).map(k=>[k,{accepted:0,checks:0}]));
  const total={native:0,scaled:0,mutants:0,guard:0,edit:0,signal:0,words:0,session:0};
  const records=list(36,index=>{
    const g=generate(key,index),{start,spec,joint,tied,extreme}=g;
    const record={index,hash:hash(g),width:spec.nodes[0].width,ports:g.blocks.length};
    const plans=Object.fromEntries(Object.entries(engines).map(([k,e])=>[k,e.compile(spec)]));
    const near=extreme?1000000000n:123521n,far=10n**18n,T=(1n<<601n)*joint+1n;
    const queries=[[0n],[1n],[near],[far],[T-1n],[T],[T+1n],[(1n<<4096n)-1n-start.t]];
    for(const node of [0,1,g.blocks.length]){
      const first=clock(spec.nodes[node],start.parts[node]).first,watch={node,event:"pulse"};
      queries.push([first-1n,watch],[first,watch],[far,watch]);
    }
    const answers=queries.map(args=>oracle(g,...args));
    if(tied){
      const counts=j=>answers[j].state.counts;
      assert.deepEqual(counts(5),counts(4).map(n=>n+1n));
    }
    const digests=[hash(answers)];
    function direct(plan,s,t,watch,expected){
      const r=plan.native(s,t,watch);
      assert.equal(r.work.skipped,0n);
      assert.deepEqual(view(r),expected);
      total.native++;
    }
    for(const [j,[dt,w]] of queries.entries())if(dt<=near)direct(plans.Invariant,start,dt,w,answers[j]);
    if(extreme){
      const reduced=generate(key,index,true),dt=14400011n;
      const expected=oracle(reduced,dt);
      direct(engines.Invariant.compile(reduced.spec),reduced.start,dt,undefined,expected);
      digests.push(hash([reduced,expected]));
      total.scaled++;
    }
    for(const [k,p] of Object.entries(plans)){
      const law=p.feedback(start),cost=law.cost();
      if(!cost.accepted){
        assert.equal(law.proof(),null);
        record[k]={refusal:cost.reason};
        continue;
      }
      const info=law.info().local[0];
      metrics[k].accepted++;
      record[k]=info.type;
      const checked=k==="Concord"?p.verifyFeedback(start,law.proof()):law;
      assert(checked.matches(start));
      function check(s,dt,w,expected){
        const r=checked.advance(s,dt,w);
        assert.equal(r.work.route,"feedback");
        assert.deepEqual(view(r),expected);
        metrics[k].checks++;
      }
      for(const [j,[dt,w]] of queries.entries())check(start,dt,w,answers[j]);
      if(k!=="Concord")continue;
      if(info.type==="Signal"){
        assert.equal(info.groups,g.blocks.length);
        assert.equal(info.words,extreme?g.blocks.length:0);
        total.signal++;
        total.words+=info.words;
        record.sizes=info.sizes;
        record.words=info.words;
        const proof=law.proof();
        proof.inner.receivers[0].groups[0].size++;
        assert.throws(()=>p.verifyFeedback(start,proof),RangeError);
        total.mutants++;
      }
      const session=p.session();
      for(const j of [3,5]){
        assert.deepEqual(view(session.advance(start,...queries[j])),answers[j]);
        total.session++;
      }
      const shifted=structuredClone(start);
      shifted.parts[1].pulses++;
      assert(!checked.matches(shifted));
      assert.throws(()=>p.verifyFeedback(shifted,law.proof()),RangeError);
      total.guard++;
      const edited=structuredClone(g);
      edited.start.parts[0].x[spec.wires[0].action.digit]^=1;
      assert(checked.matches(edited.start));
      for(const dt of [near,T]){
        const expected=oracle(edited,dt);
        if(dt===near)direct(plans.Invariant,edited.start,dt,undefined,expected);
        check(edited.start,dt,undefined,expected);
        digests.push(hash(expected));
        total.edit++;
      }
      const change=structuredClone(g);
      const act=change.spec.wires[0].action;
      act.value^=8;
      const other=engines.Concord.compile(change.spec);
      assert.throws(()=>other.verifyFeedback(start,law.proof()),RangeError);
      total.mutants++;
      if(tied){
        const target=structuredClone(answers[1]);
        target.state.parts[0].x[act.digit]^=8;
        assert.deepEqual(oracle(change,1n),target);
        direct(engines.Invariant.compile(change.spec),start,1n,undefined,target);
      }
    }
    assert.equal(hash(g),record.hash);
    record.answers=hash(digests);
    return record;
  });
  return {key,metrics,total,records};
}
if(require.main===module)console.log(JSON.stringify(campaign(process.argv[2])));
