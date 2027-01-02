"use strict";
const {createHash}=require("node:crypto");
const assert=require("node:assert/strict");
const Axis=require("../web/axis.js");
const seed=process.argv[2];
assert(seed==="development" || /^[0-9a-f]{32}$/.test(seed),"expected development or a 128-bit lowercase hex seed");
const series=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?v+"n":v);
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const N=5;

function generate(index){
  let k=0;
  const draw=n=>parseInt(hash(["turntable-v1",seed,index,k++]).slice(0,8),16)%n;
  const odd=()=>1+2*draw(8);
  const permute=a=>{
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  const fan=index%2===1;
  const duration=series(N,()=>3+draw(4));
  const prefix=series(N+1,i=>duration.slice(0,i).reduce((a,b)=>a+b,0));
  const L=prefix[N];
  const stride=[fan?3:31,...permute([37,41,43,47,53,59,61,67]).slice(0,N-1)];
  const places=permute(series(N,i=>i));
  const scale=series(N,odd);
  const shear=series(N,()=>permute([1,-1,3,-3]));
  const encode=(y,r)=>{
    const x=[];
    const dot=shear[r].reduce((a,b,i)=>a+b*y[(r+i+1)%N],0);
    for(let i=0;i<N;i++) x[places[i]]=(y[(r+i)%N]+(i?scale[r]*dot:0))&15;
    return x;
  };
  const decode=(x,r)=>{
    const y=[];
    const dot=shear[r].reduce((a,b,i)=>a+b*x[places[i+1]],0);
    for(let i=0;i<N;i++) y[(r+i)%N]=(x[places[i]]-(i?scale[r]*dot:0))&15;
    return y;
  };
  const rows=series(N,r=>series(N,i=>[odd(),draw(16),fan&&i&&r===0?odd():0]));
  const publicRows=rows.map((coeff,r)=>{
    const step=x=>{
      const y=decode(x,r);
      const z=coeff.map(([a,b,c],i)=>(a*y[i]+b+c*y[0])&15);
      return encode(z,(r+1)%N);
    };
    const zero=step(Array(N).fill(0));
    const cols=series(N,i=>step(series(N,j=>+(j===i))));
    const matrix=zero.map((v,i)=>[...cols.map(col=>(col[i]-v)&15),v]);
    return {next:(r+1)%N,delay:duration[r],emit:true,matrix};
  });
  const machine=(width,rows)=>({kind:"machine",width,rows});
  const nodes=[machine(N,publicRows)];
  const counts=series(N,()=>draw(500));
  const streams=stride.map((d,i)=>{
    const at=prefix[i]+(i&&i%2?0:1+draw(duration[i]-1));
    const other=i!==1&&at>1&&draw(2)?1+draw(at-1):L;
    const dates=[...new Set([at,other,L])].sort((a,b)=>a-b);
    nodes.push(machine(0,dates.map((t,j)=>({
      emit:t===at||t===other,next:(j+1)%dates.length,delay:t-(dates[j-1]||0),matrix:[]
    }))));
    const start=i===1?0:draw(d);
    const mask=[3,5,11,13][draw(4)];
    const every=2*d;
    const phase=(every-(counts[i]+2*start+1+Number(other<at))%every)%every;
    const wire={from:i+1,to:0,event:"pulse",every,phase,action:{op:"xor",digit:places[0],value:mask}};
    return {at,start,d,mask,wire};
  });
  const wires=permute(streams.map(s=>s.wire));
  const initial=series(N,()=>draw(16));
  const state={t:10n**23n+BigInt(draw(100)),counts:wires.map(()=>BigInt(draw(1000))),calls:0n,clocks:0n,
    parts:nodes.map((_,i)=>({q:0,age:0,x:i?[]:encode(initial,0),pulses:BigInt(i?counts[i-1]:draw(200)),rounds:BigInt(500+draw(500))}))};
  const laps=(1n<<BigInt(128+index*113))+BigInt(draw(1e9));
  return {program:{nodes,wires},state,initial,rows,duration,prefix,L,streams,laps,encode,fan};
}

function literal(program,initial,dt,watch){
  const state=structuredClone(initial);
  for(let t=0n;t<dt;t++){
    state.t++;
    const emit=state.parts.map((part,i)=>{
      const row=program.nodes[i].rows[part.q];
      if(++part.age<row.delay) return false;
      part.q=row.next;
      part.age=0;
      part.rounds++;
      const x=[...part.x,1];
      part.x=row.matrix.map(a=>a.reduce((v,b,j)=>v+b*x[j],0)%16);
      if(row.emit) part.pulses++;
      return row.emit;
    });
    program.wires.forEach(({from,to,every,phase,action},i)=>{
      if(emit[from]&&(state.parts[from].pulses+BigInt(phase))%BigInt(every)===0n){
        state.parts[to].x[action.digit]^=action.value;
        state.counts[i]++;
      }
    });
    if(watch&&emit[watch.node]) return {state,hit:{...watch,t:state.t,lanes:[]}};
  }
  return {state,hit:null};
}

function reference(g){
  const {rows,prefix,streams,L,initial,fan,program}=g;
  const project=streams.map(({d},i)=>{
    const pair=fan&&i!==0;
    const period=d*(pair?3:1);
    function lap(input,t,stop){
      let v=input&15,u=input>>4;
      for(let r=0;r<N;r++){
        const s=streams[r];
        if(stop>=s.at&&t%s.d===s.start){
          if(i===r) v^=s.mask;
          if(pair&&r===0) u^=s.mask;
        }
        if(stop<prefix[r+1]) break;
        const [a,b,c]=rows[r][i];
        v=(a*v+b+c*u)&15;
        if(pair) u=(rows[r][0][0]*u+rows[r][0][1])&15;
      }
      return v+16*u;
    }
    const run=(x,n)=>{
      for(let t=0;t<n;t++) x=lap(x,t,L);
      return x;
    };
    const powers=[Uint8Array.from(series(pair?256:16,x=>run(x,period)))];
    return (laps,tail)=>{
      let x=initial[i]+(pair?16*initial[0]:0);
      for(let k=laps/BigInt(period),j=0;k;k>>=1n,j++){
        if(j===powers.length){
          const prev=powers[j-1];
          powers.push(prev.map(v=>prev[v]));
        }
        if(k&1n) x=powers[j][x];
      }
      const rest=Number(laps%BigInt(period));
      return lap(run(x,rest),rest,tail);
    };
  });
  return dt=>{
    const laps=dt/BigInt(L),tail=Number(dt%BigInt(L));
    const state=structuredClone(g.state);
    state.t+=dt;
    state.parts.forEach((part,i)=>{
      const cycle=program.nodes[i].rows;
      part.rounds+=BigInt(cycle.length)*laps;
      part.pulses+=BigInt(i?2:N)*laps;
      part.age=tail;
      while(part.age>=cycle[part.q].delay){
        const row=cycle[part.q++];
        part.age-=row.delay;
        part.rounds++;
        if(row.emit) part.pulses++;
      }
    });
    const y=project.map(f=>f(laps,tail));
    if(fan) for(const v of y.slice(1)) assert.equal(v>>4,y[0],"driver copy");
    state.parts[0].x=g.encode(y.map(v=>v&15),state.parts[0].q);
    program.wires.forEach(({from},i)=>{
      const s=streams[from-1];
      const first=BigInt(s.start*L+s.at);
      if(dt>=first) state.counts[i]+=1n+(dt-first)/BigInt(s.d*L);
    });
    return {state,hit:null};
  };
}

function exercise(record,g,control){
  const {state:s,L,streams,laps}=g;
  const program=structuredClone(g.program);
  if(control) program.nodes[2].rows.at(-1).delay++;
  record.input=hash([program,s,g.rows,g.initial,laps]);
  const p=Axis.compile(structuredClone(program));
  const f=p.feedback(structuredClone(s));
  const info=f.info();
  record.accepted=info.accepted;
  record.reason=info.reason;
  const proof=f.proof();
  const answers=[];
  const watch={node:2,event:"pulse"};
  function compare(dt,expected,watch,giant=false){
    const methods=[["runner",f]];
    if(giant) methods.push(["verified",checked]);
    else methods.push(["automatic",p],["native",{advance:(...args)=>p.native(...args)}]);
    for(const [name,runner] of methods){
      record.step=[name,answers.length];
      const start=structuredClone(s);
      const {state,hit,work}=runner.advance(start,dt,watch);
      assert.deepEqual(start,s,"input mutation");
      assert.deepEqual({state,hit},expected,"full state or watch");
      if(giant) assert.equal(work.route,"feedback");
      if(name==="native") assert.equal(work.skipped,0n);
      answers.push(hash([name,dt,watch,state,hit,work.route]));
      record.comparisons++;
    }
  }
  if(control){
    assert.equal(info.accepted,false);
    assert.equal(info.reason,"tape limit");
    assert.equal(proof,null);
  }else{
    assert.equal(info.accepted,true,info.reason);
    const a=info.local[0];
    assert.equal(a.type,"Coordinates");
    assert.equal(a.stages,N);
    assert.equal(a.period,streams.reduce((p,s)=>p*BigInt(s.d),BigInt(L)));
    assert.equal(a.components.length,g.fan?N:N+1);
    record.ranks=a.ranks;
    record.period=a.period;
    record.proof=hash(proof);
  }
  const checked=control?null:p.verifyFeedback(structuredClone(s),structuredClone(proof));
  const exact=control?null:reference(g);
  const tie=streams[1].at;
  for(const ticks of [0,tie-1,tie,tie+1,83*L+1,143*L-1]){
    const dt=BigInt(ticks);
    const expected=literal(program,s,dt);
    if(exact) assert.deepEqual(exact(dt),expected,"cross-check");
    compare(dt,expected);
  }
  for(const dt of [BigInt(tie-1),BigInt(tie+3)]) compare(dt,literal(program,s,dt,watch),watch);
  if(!control){
    for(const i of [0,1,2,3,4]){
      const {at,start,d}=streams[i];
      const target=(laps*BigInt(d)+BigInt(start))*BigInt(L)+BigInt(at);
      for(const dt of [target-1n,target,target+1n]){
        compare(dt,exact(dt),undefined,true);
        record.giant++;
      }
    }
  }
  delete record.step;
  record.results=hash(answers);
  record.ok=true;
}

const cases=[];
for(let i=0;i<12;i++) for(const control of [false,true]){
  const record={index:i,fan:Boolean(i%2),control,comparisons:0,giant:0,ok:false};
  cases.push(record);
  try{exercise(record,generate(i),control);}
  catch(error){record.error=String(error).slice(0,450);}
}
const failures=cases.filter(c=>!c.ok).length;
const sum=k=>cases.reduce((s,c)=>s+c[k],0);
console.log(json({seed,cases,digest:hash([seed,cases]),failures,comparisons:sum("comparisons"),giant:sum("giant")}));
if(failures) process.exitCode=1;
