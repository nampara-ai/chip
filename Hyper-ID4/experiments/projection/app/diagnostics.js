  Railway.prototype.select=function(policy){
    check(["auto","project","legacy"].includes(policy),"Unknown policy");
    this.policy=policy;
    this.plan=null;
    this.work=blank();this.moves=[];
    this._compile();
    return this.read();
  };
  Railway.prototype.probe=function(deadline){
    int(deadline,0,2**20);
    const run=(compiler,policy)=>{
      const {devices,wires}=board(this.next,this.states.map(s=>s.ram[3]),this.visibility);
      return compiler.compile(devices,wires,policy).run(copy(this.states),deadline);
    };
    const a=run(Projection,this.policy),b=run(ID4,"dense");
    const same=(xs,ys)=>xs.length===ys.length&&xs.every((v,i)=>v===ys[i]);
    check(a.elapsed===b.elapsed&&a.elapsed<=deadline&&(a.elapsed>0||deadline===0),"Clock discrepancy");
    check(same(a.hits,b.hits),"Public signal discrepancy");
    check(same(a.counts,b.counts),"Transfer count discrepancy");
    check(a.states.length===b.states.length,"Processor count discrepancy");
    for(const [i,x] of a.states.entries()){
      const y=b.states[i];
      check(x.pc===y.pc&&x.regs===y.regs&&x.flags===y.flags&&same(x.ram,y.ram),"State discrepancy at station "+(i+1));
    }
    return {clocks:a.elapsed,states:a.states,transfers:a.counts.reduce((s,x)=>s+x,0),
      signals:a.hits.filter(x=>x!==0n).length,mode:a.work.mode};
  };
