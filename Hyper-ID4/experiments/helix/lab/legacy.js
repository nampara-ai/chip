const H=require("../../helix/web/helix.js");
const old=require("../evidence/transfer.json");
const rows=[];
let current;
const S={compile(spec){
    const p=H.compile(spec);
    function hierarchy(x){
        const oldRunner=p.hierarchy(x);
        assert.equal(oldRunner.info().accepted,false);
        assert.equal(oldRunner.info().reason,"unresolved core");
        const runner=p.feedback(x),info=runner.info();
        assert(info.accepted);
        const dt=(1n<<250n)+x.t+BigInt(current.index);
        const expected=p.orbit(x,dt);
        assert(expected.work.skipped>0n);
        invariant(current.input,x,expected,dt);
        for(const method of [runner,p]){
            const z=method.advance(x,dt);
            assert.equal(z.work.route,"feedback");
            assert.deepStrictEqual(z.state,expected.state);
            assert.equal(z.hit,null);
        }
        current.clocks.push({periods:info.periods,steps:info.steps,lifts:info.lifts,fibers:info.fibers,
            transient:info.transient,referencePeriod:expected.work.period,digest:hash(expected.state)});
        return runner;
    }
    return {...p,hierarchy,verify:p.verifyFeedback};
}};
for(const original of old.rows.filter(r=>r.kind==="feedback")){
    const c=generate(old.seed,original.index);
    assert.equal(hash(c.spec),original.spec);
    current={index:original.index,input:c,clocks:[],builds:[],routes:{},queries:0,hits:0,misses:0};
    exercise(c,current);
    delete current.input;
    for(const k of ["observations","queries","hits","misses","first"])assert.equal(String(current[k]),String(original[k]).replace(/n$/,""));
    assert.equal(current.clocks.length,2);
    assert(current.builds.every(b=>b.accepted));
    rows.push(current);
}
assert.equal(rows.length,old.exploratory);
console.log(encode({seed:old.seed,graphs:rows.length,builds:rows.length*2,
    comparisons:rows.reduce((a,r)=>a+Object.values(r.routes).reduce((p,q)=>p+q,0),0),wide:4*rows.length,rows}));
