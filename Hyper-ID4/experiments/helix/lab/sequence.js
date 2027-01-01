const H=require("../../helix/web/helix.js");
const fs=require("node:fs");
const now=()=>process.hrtime.bigint();
const [mode,seed,file]=process.argv.slice(2);
assert(seed&&["run","check"].includes(mode));
const run=mode==="run";
const names=["strata","helix","orbit","feedback"];
const host={cpu:require("node:os").cpus()[0].model,affinity:fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s+(.*)$/m)[1],node:process.version};
if(run){
    assert.match(host.affinity,/^[0-9]+$/);
    assert.equal(process.env.OMP_NUM_THREADS,"1");
}
const rows=[];
const size=8;
const med=a=>a.slice().sort((a,b)=>a-b)[a.length>>1];
function measure(c,index){
    const control=S.compile(c.spec);
    const tests=[];
    for(let j=0;j<size;j++){
        const s=initial(c.spec);
        const offset=parseInt(hash([seed,index,j]).slice(0,8),16);
        for(const [i,x] of s.parts.entries()){
            x.x[(i+j)%3]=4*((j+i)%4);
            x.rounds=BigInt(i+j);
        }
        s.t=(1n<<117n)+BigInt(offset);
        const dt=BigInt(400000+offset%800000);
        const target=control.orbit(s,dt);
        invariant(c,s,target,dt);
        if(j===0)assert.deepStrictEqual(control.native(s,dt).state,target.state);
        const before=control.orbit(s,dt-347n).state;
        assert.deepStrictEqual(literal(c.spec,before,347n).state,target.state);
        tests.push({s,dt,target:target.state});
    }
    const inputs=hash(tests);
    const times=Object.fromEntries(names.map(k=>[k,[]])),routes=[];
    let proof;
    for(let r=-1;r<(run?7:1);r++){
        for(let i=0;i<names.length;i++){
            const name=names[(i+index+r+1)%names.length];
            const start=now(),p=(name==="strata"?S:H).compile(c.spec);
            const a=name==="feedback"?p.feedback(tests[0].s):
              name==="orbit"?{advance:p.orbit}:p.session({uses:tests.length});
            const answers=tests.map(({s,dt})=>a.advance(s,dt));
            const ns=Number(now()-start);
            for(const [j,u] of answers.entries()){
                assert.deepStrictEqual(u.state,tests[j].target);
                assert.equal(u.hit,null);
            }
            if(name==="feedback"){
                const info=a.info();
                const check={accepted:info.accepted,steps:info.steps,fibers:info.fibers,lifts:info.lifts,reason:info.reason};
                if(proof)assert.deepStrictEqual(proof,check);
                proof=check;
                if(info.accepted)assert(answers.every(u=>u.work.route==="feedback"));
            }
            if(r>=0){
                if(name==="helix")routes.push(answers.map(u=>u.work.route));
                times[name].push(ns);
            }
        }
    }
    assert.equal(hash(tests),inputs);
    return {facts:{index,graph:hash(c.spec),inputs,proof},times,routes};
}
for(const r of require("../evidence/transfer.json").rows.filter(v=>v.kind==="feedback")){
    rows.push(measure(generate("variable/"+seed,r.index),r.index));
}
function summary(xs){
    const compare=(ref,k)=>{
        const a=xs.map(r=>med(r.times[ref])/med(r.times[k]));
        return {ratio:+Math.exp(a.reduce((s,v)=>s+Math.log(v),0)/a.length).toPrecision(10),
          wins:a.filter(n=>n>1).length,losses:a.filter(n=>n<1).length};
    };
    return {total:xs.length,accepted:xs.filter(x=>x.facts.proof.accepted).length,
        auto:compare("strata","helix"),compiled:compare("orbit","feedback"),
        forced:compare("feedback","helix"),recurrent:compare("orbit","helix")};
}
function validate(x){
    assert.equal(x.seed,seed);
    assert.match(x.host.affinity,/^[0-9]+$/);
    assert.deepStrictEqual(x.rows.map(r=>r.facts),rows.map(r=>r.facts));
    for(const r of x.rows){
        assert.deepStrictEqual(Object.keys(r.times),names);
        for(const a of Object.values(r.times))assert(a.length===7&&a.every(n=>Number.isSafeInteger(n)&&n>0));
        assert.equal(r.routes.length,7);
        for(const v of r.routes)assert(v.length===size&&v.every(k=>["orbit","native","feedback","anchor","hierarchy","mosaic"].includes(k)));
    }
    assert.deepStrictEqual(x.summary,summary(x.rows));
}
if(run){
    const x={host,seed,rows,summary:summary(rows)};
    validate(x);
    console.log(encode(x));
}else{
    const x=JSON.parse(fs.readFileSync(file,"utf8"));
    validate(x);
    for(const tamper of [y=>y.rows.pop(),y=>y.summary.auto.ratio*=2,y=>y.rows[1].times.strata.pop(),
        y=>y.rows[0].facts.inputs="",y=>y.rows[0].routes[0].pop(),y=>y.rows[1].times.helix.fill(0)]){
        const z=structuredClone(x);tamper(z);assert.throws(()=>validate(z));
    }
    console.log(encode({graphs:rows.length,mutations:6}));
}
