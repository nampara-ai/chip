"use strict";

const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const S=require("../web/strata.js");
const encode=value=>JSON.stringify(value,(_,x)=>typeof x==="bigint"?x.toString()+"n":x);
const hash=value=>createHash("sha256").update(encode(value)).digest("hex");
const range=n=>Array.from({length:n},(_,i)=>i);
const pulse=node=>({node,event:"pulse"});
const jump=value=>({op:"goto",value});
const write=(op,value,digit=2)=>({op,digit,value});

function generate(seed,index){
    let nonce=0;
    const pick=n=>createHash("sha256").update(encode([seed,index,nonce++])).digest().readUInt32BE()%n;
    function shuffle(a){
        for(let i=a.length-1;i>0;i--){
            const j=pick(i+1);
            [a[j],a[i]]=[a[i],a[j]];
        }
        return a;
    }
    const feedback=index>=48,k=1+index%2,d=2+((index>>1)%2);
    const id=shuffle(range(8)),nodes=[],wires=[],weights=[];
    function machine(i,times,flags,loop){
        const a=1+pick(15),b=1+pick(15);
        weights[id[i]]=[a,b];
        const rows=times.map((delay,j)=>{
            const emit=flags[j]==="1",u=1+pick(15),v=pick(16);
            return {delay,emit,next:j+1===times.length?loop:j+1,matrix:[
                [1,0,u,v],[0,1,16-u,(a+b*Number(emit)-v)&15],[0,0,pick(16),pick(16)]
            ]};
        });
        nodes[id[i]]={kind:"machine",width:3,rows};
    }
    function burst(i,period,pattern){
        const cuts=shuffle(range(period-1).map(t=>t+1)).slice(0,pattern.length-1).sort((a,b)=>a-b);
        cuts.push(period);
        machine(i,cuts.map((t,j)=>k*(t-(cuts[j-1]||0))),pattern,0);
    }
    burst(0,12,pick(2)?"101101":"011011");
    burst(1,18,pick(2)?"11010011":"01011101");
    machine(2,[3*k,2*k,7*k,4*k],"1110",3);
    for(let i=3;i<=6;i++) machine(i,[61*k,1,1,1+pick(5),1+pick(3)],pick(2)?"01110":"01101",pick(3));
    const cut=1+pick(4*k-1);
    machine(7,[1,1,k,cut,4*k-cut],"11010",3);
    function link(from,to,action,every=1,phase=pick(every)){
        wires.push({from:id[from],event:"pulse",to:id[to],action,every,phase});
    }
    link(0,3,jump(1));
    link(1,3,jump(2));
    link(0,3,write("set",pick(16)));
    link(1,3,write("add",1+pick(15)));
    link(2,3,write("xor",15));
    link(1,4,jump(1));
    link(0,4,jump(2),2);
    link(2,4,jump(0));
    link(0,4,write("add",1+pick(15),pick(2)),2);
    link(3,5,jump(1),d);
    link(4,5,jump(2),d);
    link(3,5,write("xor",[7,8,15][pick(3)]),d);
    link(4,5,write("add",1+pick(15),pick(2)),d);
    link(2,7,jump(pick(3)));
    link(5,7,write("set",pick(16)),2);
    link(5,6,jump(1),2);
    link(4,6,jump(2),d);
    link(7,6,write("xor",7));
    link(5,6,write("add",1+pick(15),pick(2)),2);
    if(feedback){
        link(6,3,jump(pick(3)),2+pick(4));
        link(6,4,write("xor",3+pick(4)),1+pick(3));
    }
    shuffle(wires);
    return {spec:{nodes,wires},weights,id,k,d,feedback,offset:pick(37),editValue:1+pick(15)};
}

function initial({nodes,wires}){
    return {t:0n,parts:nodes.map(()=>({q:0,age:0,x:[0,0,0],rounds:0n,pulses:0n})),
        counts:wires.map(()=>0n),calls:0n,clocks:0n};
}

function apply(part,{op,digit,value}){
    if(op==="goto"){
        part.q=value;
        part.age=0;
    }else if(op==="set") part.x[digit]=value;
    else if(op==="xor") part.x[digit]^=value;
    else if(op==="add") part.x[digit]=(part.x[digit]+value)&15;
    else assert.fail(op);
}

function tick({nodes,wires},s){
    s.t++;
    const marks=s.parts.map((p,i)=>{
        const row=nodes[i].rows[p.q];
        if(++p.age<row.delay) return false;
        p.age=0;
        p.q=row.next;
        p.rounds++;
        const [x,y,z]=p.x;
        p.x=row.matrix.map(([a,b,c,f])=>(a*x+b*y+c*z+f)%16);
        if(row.emit) p.pulses++;
        return row.emit;
    });
    wires.forEach(({from,to,every,phase,action},j)=>{
        if(marks[from]&&(s.parts[from].pulses+BigInt(phase))%BigInt(every)===0n){
            apply(s.parts[to],action);
            s.counts[j]++;
        }
    });
    return marks;
}

function literal(spec,start,dt,watch){
    const state=structuredClone(start);
    for(let i=0;i<Number(dt);i++){
        const marks=tick(spec,state);
        if(watch&&marks[watch.node]) return {state,hit:{...watch,t:state.t,lanes:[]}};
    }
    return {state,hit:null};
}

function wideReference({spec,k,d},start,dt){
    const state=structuredClone(start),stride=36*k*d*2,seen=new Map();
    for(let probe=0;probe<=80;probe++){
        const key=encode([state.parts.map(p=>[p.age,p.q,p.x]),
            spec.wires.map(w=>state.parts[w.from].pulses%BigInt(w.every))]);
        const prev=seen.get(key);
        if(prev){
            const period=state.t-prev.t,left=dt-(state.t-start.t),copies=left/period;
            assert(copies>0n);
            const lift=(a,b)=>a+(a-b)*copies;
            state.t=lift(state.t,prev.t);
            state.counts=state.counts.map((x,j)=>lift(x,prev.counts[j]));
            state.parts.forEach((p,i)=>{
                p.rounds=lift(p.rounds,prev.parts[i].rounds);
                p.pulses=lift(p.pulses,prev.parts[i].pulses);
            });
            for(let i=0;i<Number(left%period);i++) tick(spec,state);
            return {state,hit:null,lead:prev.t-start.t,period};
        }
        seen.set(key,structuredClone(state));
        for(let i=0;i<stride;i++) tick(spec,state);
    }
    assert.fail("Independent return search exhausted");
}

function invariant({spec,weights},start,stop,dt,watch){
    const {state,hit}=stop;
    assert.equal(state.t,hit?hit.t:start.t+dt);
    if(hit) assert(hit.t>start.t&&hit.t<=start.t+dt);
    const sums=start.parts.map(({x})=>BigInt(x[0]+x[1]));
    spec.wires.forEach(({from,to,phase,every,action},j)=>{
        const rank=s=>(s.parts[from].pulses+BigInt(phase))/BigInt(every);
        const count=rank(state)-rank(start);
        assert.equal(state.counts[j]-start.counts[j],count);
        if(action.digit<2){
            assert.equal(action.op,"add");
            sums[to]+=count*BigInt(action.value);
        }
    });
    state.parts.forEach((p,i)=>{
        const [a,b]=weights[i].map(BigInt);
        const rounds=p.rounds-start.parts[i].rounds,pulses=p.pulses-start.parts[i].pulses;
        assert.equal(BigInt((p.x[0]+p.x[1])%16),(sums[i]+a*rounds+b*pulses)%16n);
        if(watch?.node===i) assert.equal(pulses,hit?1n:0n);
    });
}

function exercise(c,row){
    const {id,k,feedback,spec}=c,p=S.compile(structuredClone(spec)),s=initial(spec);
    const observations=[];
    assert.deepStrictEqual(p.initial(),s);
    function runners(start,label){
        row.step=label;
        const g=p.hierarchy(structuredClone(start)),info=g.info();
        const entry={label,accepted:info.accepted};
        row.builds.push(entry);
        if(!info.accepted){
            entry.reason=info.reason;
            assert(feedback&&info.reason,"Required hierarchy declined");
            assert.equal(g.proof(),null);
            return {fallback:g};
        }
        entry.depth=info.depth;
        if(!feedback) assert(info.depth>=3,"Insufficient extracted depth");
        const copy=p.verify(structuredClone(start),structuredClone(g.proof()));
        return {built:g,verified:copy};
    }
    function query(label,start,dt,group,watch,expected){
        row.step=label;
        const target=expected||literal(spec,start,dt,watch);
        invariant(c,start,target,dt,watch);
        const {state,hit}=target;
        const run=(route,owner,method)=>{
            row.step=label+"/"+route;
            const input=structuredClone(start);
            const out=owner[method](input,dt,watch&&{...watch});
            assert.deepStrictEqual(input,start);
            assert.deepStrictEqual({state:out.state,hit:out.hit},{state,hit});
            row.routes[route]=(row.routes[route]||0)+1;
        };
        if(!expected) for(const name of ["direct","mosaic","native","orbit"]) run(name,p,name);
        for(const [name,runner] of Object.entries(group)) run(name,runner,"advance");
        run("automatic",p,"advance");
        observations.push([label,dt,watch,state,hit]);
        row.queries++;
        if(watch) row[hit?"hits":"misses"]++;
        return state;
    }
    function edit(start,node,action){
        const state=structuredClone(start);
        apply(state.parts[node],action);
        assert.deepStrictEqual(p.edit(structuredClone(start),node,{...action}),state);
        return state;
    }
    const reset=runners(s,"reset"),t=BigInt(36*k);
    query("empty",s,0n,reset,pulse(id[0]));
    const before=query("before",s,t-1n,reset);
    const boundary=query("tie",s,t,reset);
    assert.equal(boundary.parts[id[0]].pulses,12n);
    assert.equal(boundary.parts[id[1]].pulses,10n);
    assert.equal(boundary.parts[id[2]].pulses,3n);
    if(!feedback){
        const commands=spec.wires.filter(w=>w.to===id[3]&&w.from!==id[2]).map(w=>w.action);
        const assign=commands.find(a=>a.op==="set"),add=commands.find(a=>a.op==="add");
        const last=commands.findLast(a=>a.op==="goto"),child=boundary.parts[id[3]];
        assert.equal(child.q,last.value);
        assert.equal(child.age,0);
        assert.equal(child.x[2],(assign.value+(commands.indexOf(add)>commands.indexOf(assign)?add.value:0))%16);
    }
    query("after",s,t+1n,reset);
    assert.deepStrictEqual(query("watched-tie",before,1n,reset,pulse(id[0])),boundary);
    const watch=pulse(id[6]),first=literal(spec,s,360n,watch).hit;
    assert(first&&first.t>1n&&first.t<=61n*BigInt(k));
    row.first=first.t;
    query("before-first",s,first.t-1n,reset,watch);
    query("on-first",s,first.t,reset,watch);
    query("past-first",s,first.t+31n,reset,watch);
    const changed=edit(s,id[5],write("xor",c.editValue,0));
    query("payload",changed,159n,reset);
    let branch=literal(spec,boundary,BigInt(c.offset)).state;
    branch=edit(branch,id[1],jump(1));
    branch=edit(branch,id[6],write("set",c.editValue,1));
    branch.t+=1n<<181n;
    branch.parts.forEach((part,i)=>{
        const bias=(1n<<BigInt(90+i))+BigInt(i+1);
        part.rounds+=bias;
        part.pulses+=bias;
    });
    branch.counts=branch.counts.map((x,i)=>x+(1n<<BigInt(70+i)));
    query("old-guard",branch,37n,reset);
    const rebuilt=runners(branch,"edited");
    query("silent",branch,313n,rebuilt,pulse(id[2]));
    query("resumed",branch,401n,rebuilt,pulse(id[5]));
    query("late",branch,881n,rebuilt);
    if(!feedback){
        const dt=(1n<<BigInt(121+row.index*5))+BigInt(991+c.offset);
        const expected=wideReference(c,branch,dt);
        row.wide={dt,lead:expected.lead,period:expected.period};
        query("wide",branch,dt,rebuilt,undefined,expected);
    }
    row.observations=hash(observations);
    delete row.step;
}

function main(seed){
    const rows=[];
    for(let index=0;index<60;index++){
        const c=generate(seed,index);
        const row={index,kind:c.feedback?"feedback":"required",spec:hash(c.spec),builds:[],
            routes:{},queries:0,hits:0,misses:0};
        rows.push(row);
        try{
            exercise(c,row);
        }catch(error){
            row.failure=String(error.message).slice(0,1200);
        }
    }
    const builds=rows.flatMap(r=>r.builds);
    const failed=rows.filter(r=>Object.hasOwn(r,"failure")).length;
    const total=field=>rows.reduce((n,r)=>n+r[field],0);
    const ledger={version:1,seed,graphs:rows.length,required:48,exploratory:12,
        accepted:builds.filter(x=>x.accepted).length,declined:builds.filter(x=>!x.accepted).length,
        queries:total("queries"),hits:total("hits"),misses:total("misses"),
        comparisons:rows.reduce((n,r)=>n+Object.values(r.routes).reduce((a,b)=>a+b,0),0),
        failed,rows};
    process.stdout.write(encode(ledger)+"\n");
    if(failed) process.exitCode=1;
}

if(process.argv.length!==3||!process.argv[2]) throw new Error("Usage: node transfer/check.js SEED");
main(process.argv[2]);
