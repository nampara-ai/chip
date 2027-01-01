const ledger=require("../evidence/campaign.json");
function measure(row){
  const c=generate(ledger.seed,row.index);
  assert.equal(hash(c),row.input);
  const {nodes,wires}=c.spec;
  assert.equal(nodes.length,1);
  const {rows,width}=nodes[0];
  for(const [j,r] of rows.entries()){
    assert.equal(r.next,(j+1)%rows.length);
    assert.equal(r.emit,j===rows.length-1);
  }
  function lap(x){
    let y=x.slice();
    for(const r of rows){
      y=r.matrix.map(a=>y.reduce((acc,z,k)=>acc+a[k]*z,a[width])&15);
      if(r.emit)for(const w of wires){
        assert.equal(w.every,1);
        assert.equal(w.action.op,"xor");
        y[w.action.digit]^=w.action.value;
      }
    }
    return y;
  }
  const zeros=seq(width,()=>0),bias=lap(zeros);
  const columns=seq(width,j=>lap(seq(width,i=>+(i===j))).map((v,i)=>(v-bias[i])&3));
  const low=seq(width,i=>columns.map(a=>a[i]));
  let value=c.start.parts[0].x.map(v=>v&3),scratch=zeros.slice();
  const start=value.slice();
  let period=0;
  do{
    for(let i=0;i<width;i++){
      let z=bias[i];
      for(let j=0;j<width;j++)z+=low[i][j]*value[j];
      scratch[i]=z&3;
    }
    if(period<5||period%257===0)assert.deepEqual(scratch,lap(value).map(v=>v&3));
    [value,scratch]=[scratch,value];
    period++;
    assert(period<=500000);
  }while(value.some((x,i)=>x!==start[i]));
  const p=L.compile(c.spec),g=p.feedback(c.start),proof=g.proof().receivers[0];
  assert.equal(proof.effect.depth,0);
  assert.equal(g.info().lifts,row.lifts);
  const periods=proof.effect.terms.map(t=>t.span);
  assert.equal(row.lifts,periods.reduce((a,b)=>a+b,0));
  for(const k of periods)assert.equal(period%k,0);
  const t=BigInt(period)*BigInt(rows.reduce((n,r)=>n+r.delay,0));
  assert.deepEqual(g.advance(c.start,t).state.parts[0].x.map(v=>v&3),start);
  return {index:row.index,kind:row.kind,period,periods,lifts:row.lifts};
}
const sample=ledger.rows.filter(r=>r.kind==="split"||r.kind==="driver").map(measure);
console.log(json(sample));
