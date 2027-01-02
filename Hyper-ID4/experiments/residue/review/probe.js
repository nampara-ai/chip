{
  const {compile}=require("../web/residue.js");
  const family=process.argv[3]||process.env.PANEL;
  const dense=family==="dense",tail=family==="tail";
  const elapsed=(fn,ns)=>{
    const a=process.hrtime.bigint();
    const y=fn();
    ns.push(Number(process.hrtime.bigint()-a));
    return y;
  };
  const observations=[];
  for(let index=0;index<(dense?8:tail?12:32);index++){
    const c=dense?hidden(seed,index+40):generate(index);
    if(c.mode==="invertible")continue;
    const {spec,start}=c;
    const horizon=c.wide??c.boundary;
    const near=200000n+BigInt(index);
    const ref=tail?oracle(c,start):null;
    const answer=t=>dense?oracle(spec,start,t):tail?ref.exact(t):exact(c,start,t);
    const expected=[near,horizon].map(answer);
    const row={index,bits:horizon.toString(2).length,build:[],native:[],first:[],warm:[],distant:[]};
    observations.push(row);
    const p=compile(spec);
    const state=structuredClone(start);
    const native=t=>{
      const result=p.native(start,t);
      assert.equal(result.work.skipped,0n);
      return dense?observe(result.state):{state:result.state,hit:result.hit};
    };
    assert.deepEqual(native(near),expected[0]);
    const plan=elapsed(()=>{
      const p=compile(spec);
      return dense?p.project(start):p.feedback(start);
    },row.build);
    if(dense)assert(plan.accepted);
    else assert.equal(plan.info().local[0].type,tail?"Tail":"Memory");
    const query=t=>{
      if(dense)return plan.advance(t);
      const {state,hit,work}=plan.advance(start,t);
      assert.equal(work.route,"feedback");
      return {state,hit};
    };
    assert.deepEqual(elapsed(()=>query(horizon),row.first),expected[1]);
    assert.deepEqual(query(near),expected[0]);
    const jobs=[()=>assert.deepEqual(elapsed(()=>native(near),row.native),expected[0]),
      ()=>assert.deepEqual(elapsed(()=>query(near),row.warm),expected[0]),
      ()=>assert.deepEqual(elapsed(()=>query(horizon),row.distant),expected[1])];
    for(let pass=0;pass<6;pass++){
      for(let j=0;j<3;j++)jobs[(pass%3+(pass<3?1:2)*j)%3]();
    }
    assert.deepEqual(start,state);
  }
  console.log(JSON.stringify({seed,family,observations}));
}
