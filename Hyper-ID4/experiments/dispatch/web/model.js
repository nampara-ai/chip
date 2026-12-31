"use strict";
const Railway=(()=>{
  const {compile}=typeof module!=="undefined"?require("./compiler.js"):ID4;
  const clocks=27,maxBeat=10000000,limit=4096;
  const queues=[2,1,0,1,1,1,2,0],dwells=[2,3,2,4,3,2,3,2];
  const routes=[[1],[2,6],[3],[0],[5],[6,2],[7],[4]];
  const tile=[0xb3,0xa8,0xb1,0x21,0xe3,0x90,0xf3,0xab,0,0xc1,0xb0,0xd2,0xf2,0xab,0x1b,0xd3,
              0xb2,0xf3,0xb1,0,0xc1,0xb0,0x22,0xc0,0,0,0,0,0,0,0,0];
  const rom=Array.from({length:256},(_,i)=>tile[i%tile.length]);
  function check(ok,message="Invalid saved railway"){
    if(!ok)throw Error(message);
  }
  function int(x,a,b){
    check(Number.isSafeInteger(x)&&x>=a&&x<=b);
    return x;
  }
  function checksum(payload){
    const s=JSON.stringify(payload);
    let h=2166136261;
    for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
    return (h>>>0).toString(16).padStart(8,"0");
  }
  function board(next,open,visibility){
    const devices=[],wires=[];
    for(let i=0;i<8;i++){
      const watch={op:[255,0xc0],regs:[0xf00,0x100]};
      const view=visibility==="all"||(visibility==="switches"&&(i===1||i===5));
      devices.push({rom,watches:open[i]?[watch]:[],publish:open[i]&&view?1n:0n});
      if(open[i])wires.push({source:i,target:next[i],trigger:1n,field:"reg",index:2,digit:0,scale:1,bias:0,mode:"add"});
    }
    return {devices,wires};
  }
  function initial(){
    return queues.map((q,i)=>({pc:0,regs:16,flags:0,ram:[q,0,dwells[i]-1,1,...Array(12).fill(0)]}));
  }
  function blank(){
    return {mode:"dense",steps:0,folded:0,replays:0,groups:0,events:0,clocks:0,switches:0,signals:0};
  }
  function copy(states){
    return states.map(s=>({...s,ram:s.ram.slice()}));
  }
  class Railway{
    constructor(policy="auto"){
      this.policy=policy;
      this.clocksPerBeat=clocks;
      this.reset();
    }
    reset(){
      this.end=0;this.ops=[];this.points=[];
      this._origin();
      this._compile();
      return this.read();
    }
    _origin(){
      this.beat=0;this.cursor=0;this.next=routes.map(x=>x[0]);
      this.visibility="quiet";this.states=initial();this.sent=Array(8).fill(0);
      this.work=blank();this.moves=[];this.plan=null;
    }
    _compile(){
      if(!this.plan){
        const {devices,wires}=board(this.next,this.states.map(s=>s.ram[3]),this.visibility);
        this.links=wires;
        this.plan=compile(devices,wires,this.policy);
      }
      this.work.groups=this.plan.info().groups;
    }
    _apply(i,k,v){
      if(k==="observe"){
        check(i===-1&&["quiet","all","switches"].includes(v));
        this.visibility=v;
        this.plan=null;
        return;
      }
      const s=this.states[int(i,0,7)].ram;
      switch(k){
        case "open":check(typeof v==="boolean");s[3]=Number(v);this.plan=null;break;
        case "dwell":s[2]=int(v,1,12)-1;s[1]=Math.min(s[1],s[2]);break;
        case "next":check(routes[i].includes(v),"No track to that station");this.next[i]=v;this.plan=null;break;
        case "delta":{
          check(v===1||v===-1);
          const total=this.states.reduce((n,x)=>n+x.ram[0],0);
          check(s[0]+v>=0,"Station has no trains");
          check(total+v<=15,"Network limit is 15 trains");
          s[0]+=v;break;
        }
        default:throw Error("Unknown intervention");
      }
    }
    _record(i,k,v){
      check(this.cursor<limit,"Intervention limit reached. Export this run and reset.");
      this._apply(i,k,v);
      this.ops.length=this.cursor;
      this.ops.push([this.beat,i,k,v]);this.cursor++;
      this.points=this.points.filter(p=>p.beat<this.beat);
      this.end=this.beat;
      this.work=blank();this.moves=[];this._compile();
      return this.read();
    }
    edit(i,action){
      const entries=Object.entries(action);
      check(entries.length===1&&entries[0][0]!=="observe");
      return this._record(int(i,0,7),...entries[0]);
    }
    observe(value){return this._record(-1,"observe",value)}
    _checkpoint(){
      if(this.points.length>=512)this.points.shift();
      this.points.push({beat:this.beat,cursor:this.cursor,states:copy(this.states),
        next:this.next.slice(),sent:this.sent.slice(),visibility:this.visibility});
    }
    _span(beats,animate,seek){
      const target=beats*clocks;
      let remain=target;
      this._compile();
      let plan=this.plan;
      if(seek&&this.visibility!=="quiet"){
        const {devices,wires}=board(this.next,this.states.map(s=>s.ram[3]),"quiet");
        plan=compile(devices,wires,"auto");
      }
      while(remain){
        const q=plan.run(this.states,remain);
        check(q.elapsed>0&&q.elapsed<=remain,"Compiler made no progress");
        this.states=q.states;
        for(let i=0;i<q.counts.length;i++)if(q.counts[i]){
          const {source,target}=this.links[i];
          this.sent[source]+=q.counts[i];
          if(animate)this.moves.push({from:source,to:target});
        }
        const w=this.work;
        w.mode=q.work.mode;
        w.steps+=q.work.steps;w.folded+=q.work.folded;
        w.replays+=q.work.replays;w.switches+=q.work.switches;
        w.clocks+=q.elapsed;
        let signals=0;
        for(const h of q.hits)if(h)signals++;
        w.signals+=signals;
        w.events+=Number(signals>0);
        remain-=q.elapsed;
      }
      this.beat+=beats;
    }
    _go(target,seek){
      const animate=!seek&&target===this.beat+1;
      this.work=blank();this.moves=[];
      for(;;){
        while(this.cursor<this.ops.length&&this.ops[this.cursor][0]===this.beat){
          const [,i,k,v]=this.ops[this.cursor++];
          this._apply(i,k,v);
        }
        if(this.beat===target)break;
        const cut=Math.min(this.ops[this.cursor]?.[0]??target,target);
        this._span(cut-this.beat,animate,seek);
      }
      this._compile();
      if(!seek&&(this.beat%1024===0||this.beat>this.end+1000))this._checkpoint();
      this.end=Math.max(this.end,this.beat);
      return this.read();
    }
    advance(beats){
      int(beats,1,100000);
      check(this.beat+beats<=maxBeat,"Timeline full. Export this run and reset.");
      return this._go(this.beat+beats,false);
    }
    seek(t){
      int(t,0,this.end);
      if(t<this.beat)this._origin();
      for(const p of this.points)if(p.beat>this.beat&&p.beat<=t){
        this.next=p.next.slice();this.states=copy(p.states);this.sent=p.sent.slice();
        this.visibility=p.visibility;this.plan=null;this.beat=p.beat;this.cursor=p.cursor;
      }
      return this._go(t,true);
    }
    read(){
      return {beat:this.beat,end:this.end,visibility:this.visibility,work:{...this.work},
        moves:this.moves.map(x=>({...x})),stations:this.states.map((s,i)=>({queue:s.ram[0],open:!!s.ram[3],
          dwell:s.ram[2]+1,remaining:s.ram[1],next:this.next[i],sent:this.sent[i]}))};
    }
    dump(){
      const data=["Cedar Basin",1,this.beat,this.end,this.ops];
      return JSON.stringify({data,check:checksum(data)});
    }
    load(text){
      check(typeof text==="string"&&text.length<=262144);
      const doc=JSON.parse(text);
      check(doc&&Array.isArray(doc.data)&&doc.data.length===5);
      const [name,version,head,end,ops]=doc.data;
      check(name==="Cedar Basin"&&version===1&&Array.isArray(ops)&&ops.length<=limit);
      int(end,0,maxBeat);int(head,0,end);
      let last=0;
      for(const op of ops){
        check(Array.isArray(op)&&op.length===4);
        last=int(op[0],last,end);
      }
      check(doc.check===checksum(doc.data),"Save checksum mismatch");
      const fresh=new Railway(this.policy);
      fresh.end=end;fresh.ops=ops;
      fresh.seek(end);
      if(head!==end)fresh.seek(head);
      Object.assign(this,fresh);
      return this.read();
    }
  }
  Railway.board=board;
  Railway.initial=initial;
  return Railway;
})();
if(typeof module!=="undefined")module.exports=Railway;
