"use strict";
const assert=require("node:assert/strict");
const {repeat,periodic,then,word}=require("../web/words.js");
const count={schedules:0,word:0,lifted:0,repeat:0,periodic:0,rejections:0};
const big=(1n<<257n)+1537n;
const huge=[(1n<<32n)-1n,1n<<32n,10n**18n,(1n<<64n)-1n,big];
const H={M:[[1,1],[0,3]],v:[[1,5],[11,2],[6,7]],next:[1,2,0]};
const V={M:[[5,0],[3,1]],v:[[8,0],[2,10],[1,9]],next:[1,0,2]};
const pack=(x,y)=>(x&15)+16*(y&15);
const pair=z=>[z&15,(z>>4)&15];
function step(g,z){
  if(!g)return z;
  const q=z>>8,[x,y]=pair(z),[[a,b],[c,d]]=g.M,[i,j]=g.v[q];
  return g.next[q]*256+pack(a*x+b*y+i,c*x+d*y+j);
}
function orbit(z,f){
  const seen=new Map(),path=[];
  while(!seen.has(z)){
    seen.set(z,path.length);
    path.push(z);
    z=f(z);
  }
  const lead=BigInt(seen.get(z)),span=BigInt(path.length)-lead;
  return n=>path[Number(n<lead?n:lead+(n-lead)%span)];
}
function small(){
  assert.notEqual(step(V,step(H,0)),step(H,step(V,0)));
  for(let z=0;z<768;z++)assert.equal(step(then(H,V),z),step(V,step(H,z)));
  for(let m=1;m<=9;m++)for(let a=0;a<=3*m+1;a++)for(let b=0;b<m;b++){
    const seeds=[0,1,16,247].flatMap(z=>[z,z+256,z+512]);
    let expected=seeds.slice(),r=b;
    for(let n=0;n<=2*m+3;n++){
      const g=word(BigInt(n),BigInt(m),BigInt(a),BigInt(b),H,V);
      for(let j=0;j<seeds.length;j++){
        assert.equal(step(g,seeds[j]),expected[j],JSON.stringify({m,a,b,n,j}));
        count.word++;
      }
      count.schedules++;
      expected=expected.map(z=>step(H,z));
      r+=a;
      while(r>=m){
        expected=expected.map(z=>step(V,z));
        r-=m;
      }
    }
  }
}
function lifted(){
  const v=Array.from({length:768},(_,z)=>orbit(z,x=>step(V,x)));
  for(const [m,a,b] of [[1,0n,0],[3,5n,2],[12,8n,9],[29,17n,28],[7,big,0],[23,big+25n,3]]){
    const M=BigInt(m),scale=(1n<<73n)+87n;
    const entries=[0,1,16,247].flatMap(z=>[z,z+256,z+512]);
    const ref=entries.map(z=>orbit(z*m+b,k=>{
      const t=BigInt(k%m)+a;
      const h=step(H,Math.floor(k/m));
      return m*v[h](t/M)+Number(t%M);
    }));
    for(const n of huge){
      const g=word(n,M*scale,a*scale,BigInt(b)*scale+scale-1n,H,V);
      for(let j=0;j<entries.length;j++){
        assert.equal(step(g,entries[j]),Math.floor(ref[j](n)/m));
        count.lifted++;
      }
    }
  }
}
function repeats(){
  const space={size:4,key:([x])=>x&3};
  const trials=[
    [[[5,4],[7,3]],[2,3,1,2]],
    [[[2,12],[2,10]],[1,2,3,3]],
    [[[0,4],[8,15]],[2,3,0,1]],
    [[[1,0],[0,1]],[0,1,2,3]]
  ];
  for(const [M,next] of trials){
    const [[a,b],[c,d]]=M;
    const advance=([x,y])=>{
      const k=x&3;
      return [(a*x+b*y+next[k]-a*k+4*(1+k))&15,(c*x+d*y+5*k+1)&15];
    };
    for(let z=0;z<256;z++){
      const ref=orbit(z,j=>pack(...advance(pair(j))));
      for(const n of [0n,1n,2n,3n,4n,5n,6n,7n,19n,...huge]){
        let steps=0;
        const got=repeat(Object.freeze(pair(z)),n,space,M,x=>{
          assert.ok(++steps<=space.size);
          return advance(x);
        });
        assert.deepEqual(got,pair(ref(n)));
        count.repeat++;
      }
    }
  }
  assert.throws(()=>repeat([0],big,{size:3,key:([x])=>x&3},[[1]],([x])=>[(x+1)&15]),/observation bound/);
  count.rejections++;
}
function schedules(){
  const space={size:16,key:([x])=>x,represent:k=>[k,0]};
  const cases=[
    [[[3,0,7],[11,2,13]],[["add",3],["xor",6]]],
    [[[2,0,5],[3,1,9]],[["xor",13],["set",2],["add",8]]],
    [[[5,0,7],[5,13,7]],[["xor",6],["add",3]]]
  ];
  for(const [matrix,ops] of cases){
    const edges=ops.map(([op,value])=>({op,digit:0,value}));
    for(const [d,a,f,s] of [[1,0,1,1],[4,1,3,6],[5,4,1,7],[7,3,10,13],[11,0,2,2]]){
      const period=d*s;
      function tick(k){
        const t=k%period+1;
        let [x,y]=pair(Math.floor(k/period));
        if((t+a)%d===0){
          const [[b,,c],[i,j,h]]=matrix;
          [x,y]=[(b*x+c)%16,(i*x+j*y+h)%16];
        }
        if((t-f)%s===0){
          for(const [op,v] of ops)x=op==="set"?v:op==="add"?(x+v)%16:x^v;
        }
        return pack(x,y)*period+t%period;
      }
      for(const scale of [1,90000001]){
        const unit=BigInt(scale),run=periodic({delay:d*scale,matrix},a*scale,edges,BigInt(f)*unit,BigInt(s)*unit,space);
        for(const z of [0,1,16,245,255]){
          const ref=orbit(z*period,tick);
          const deadlines=new Set([0n,1n,...huge]);
          for(const i of [d-a,f,f+s,period,2*period+f]){
            const t=BigInt(i)*unit;
            for(const j of [t-1n,t,t+1n])deadlines.add(j);
          }
          for(const t of deadlines){
            assert.deepEqual(run(Object.freeze(pair(z)),t),pair(Math.floor(ref(t/unit)/period)),JSON.stringify({d,a,f,s,scale,z,t:String(t),ops}));
            count.periodic++;
          }
        }
      }
    }
  }
  assert.throws(()=>periodic({delay:1,matrix:[[1,0]]},0,[],1n,1n,{...space,represent:()=>[1]}),/representative/);
  count.rejections++;
}
small();
lifted();
repeats();
schedules();
console.log(JSON.stringify(count));
