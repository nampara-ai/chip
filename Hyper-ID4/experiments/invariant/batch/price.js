const fs=require("node:fs")
const host={affinity:fs.readFileSync("/proc/self/status","utf8").match(/^Cpus_allowed_list:\s+(.*)$/m)[1],
  model:require("node:os").cpus()[0].model,threads:process.env.OMP_NUM_THREADS,node:process.version}
const tick=()=>process.hrtime.bigint()
const cases=[],dt=10n**18n
for(let kind=0;kind<3;kind++)for(let index=0;index<8;index++){
  const c=generate(kind,index),{nodes,wires,state,wide}=c,spec={nodes,wires}
  const input=hash(encode([spec,state,wide]))
  const expected=oracle(c,dt)
  const start=tick()
  const p=compile(spec)
  const result=p.advance(state,dt)
  const ns=Number(tick()-start)
  assert.equal(result.work.route,"feedback")
  assert.equal(result.hit,null)
  assert.deepEqual(result.state,expected)
  assert.equal(hash(encode([spec,state,wide])),input)
  cases.push({kind,index,input,answer:hash(encode(expected)),route:result.work.route,groups:p.certificate().groups.length,ns})
}
const files=process.argv.slice(3)
if(!files.length){
  assert.match(host.affinity,/^\d+$/)
  assert.equal(host.threads,"1")
  console.log(encode({host,key,cases}))
}else{
  assert.equal(files.length,3)
  const seen=new Set()
  let first
  function check(data){
    assert.equal(data.key,key)
    assert.equal(data.cases.length,cases.length)
    assert.equal(data.host.threads,"1")
    assert.match(data.host.affinity,/^\d+$/)
    assert.deepEqual(data.host,first)
    data.cases.forEach(({ns,...x},i)=>{
      const {ns:ignore,...expected}=cases[i]
      assert.deepEqual(x,expected)
      assert(Number.isSafeInteger(ns)&&ns>0)
    })
  }
  for(const file of files){
    const a=JSON.parse(fs.readFileSync(file))
    first??=a.host
    check(a)
    seen.add(hash(encode(a)))
    for(const damage of [x=>x.cases.pop(),x=>x.cases.reverse(),x=>x.cases[3].ns=-1,
      x=>x.cases[0].answer="",x=>x.cases[16].input="",x=>x.cases[5].route="native",x=>x.cases[1].groups++]){
      const b=structuredClone(a)
      damage(b)
      assert.throws(()=>check(b),assert.AssertionError)
    }
  }
  assert.equal(seen.size,3)
  console.log(encode({key,checked:cases.length,records:seen.size,editsPerFile:7}))
}
