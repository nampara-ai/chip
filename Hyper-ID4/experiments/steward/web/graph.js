"use strict";
const StewardGraph=(()=>{
  const modules=typeof module!=="undefined";
  const {reject}=modules?require("../../confluence/web/stages.js"):Stages;
  const {signature,route,connect,advance,answer}=modules?require("./paths.js"):StewardPaths;
  function index(image,cfg){
    const capacity=Math.min(cfg.slots,Math.floor(2097152/Math.max(image.wires,1)));
    const roots=new Map(),recent=new Map(),window=Array(4*cfg.roots);
    let used=0,serial=0,dropped=0,head=0,last=null,backoff=1,wait=0;
    let bypassed=0,scans=0,hits=0,disabled=0,prior=null;
    const freq=p=>recent.get(p.id)||0;
    function touch(id){
      const old=window[head];
      if(old!==undefined){
        const n=recent.get(old);
        if(n===1)recent.delete(old);
        else recent.set(old,n-1);
      }
      window[head]=id;
      head=(head+1)%window.length;
      recent.set(id,(recent.get(id)||0)+1);
    }
    function eligible(path){
      if(!cfg.share||!roots.size)return [];
      if(cfg.adaptive&&wait){
        wait--;
        disabled++;
        return [];
      }
      const list=[];
      for(const p of roots.values())if(p.tail&&p!==path)list.push(p);
      return list;
    }
    function extend(path,t,weight,stats){
      if(path.tail||t<=path.end[weight])return;
      const donors=eligible(path);
      const full=cfg.share&&cfg.interior&&!cfg.adaptive;
      stats.boundary=cfg.share&&cfg.interior&&cfg.adaptive;
      stats.terminal=stats.boundary&&donors.some(d=>d.boundary);
      if(donors.length)stats.search=full||stats.terminal?"interior":"anchor";
      while(!path.tail){
        for(const d of donors){
          const at=d.seen.get(path.tip);
          stats.lookups++;
          if(at){connect(path,d,at,"anchor");break}
        }
        if(path.tail||path.end[weight]>=t)break;
        if(path.extensions>=4096||image.wires*(path.extensions+1)>1048576)reject("interaction index budget");
        advance(image,path,donors,full,stats);
      }
      if(donors.length){
        scans++;
        if(path.link){
          hits++;
          wait=0;
          backoff=1;
        }else if(cfg.adaptive&&path.tail){
          wait=backoff;
          backoff=Math.min(cfg.roots,2*backoff);
        }
      }
    }
    function keep(path){
      const cost=1+path.extensions;
      if(cost>capacity)return false;
      if(cfg.adaptive&&freq(path)===1&&path.link&&!path.extensions)return false;
      if(used+cost>capacity||roots.size>=cfg.roots){
        const victims=[],lost=new Map();
        let occupied=used+cost,loss=0;
        while(occupied>capacity||roots.size-victims.length>=cfg.roots){
          let v=null;
          for(const p of roots.values()){
            if(p.pins!==(lost.get(p)||0)||victims.includes(p))continue;
            if(!v||freq(p)<freq(v))v=p;
            if(!cfg.adaptive)break;
          }
          if(!v)return false;
          victims.push(v);
          loss+=Math.max(0,freq(v)-1)*(1+v.extensions);
          if(cfg.adaptive&&loss>Math.max(0,freq(path)-1)*cost)return false;
          if(v.link){
            const d=v.link.donor;
            lost.set(d,(lost.get(d)||0)+1);
          }
          occupied-=1+v.extensions;
        }
        for(const p of victims){
          roots.delete(p.id);
          if(p.link)p.link.donor.pins--;
          used-=1+p.extensions;
          dropped++;
        }
      }
      roots.set(path.id,path);
      used+=cost;
      return true;
    }
    function ask(s,t,round,unit,scalar){
      const id=signature(s),old=roots.get(id),before=dropped;
      const path=old||route(s,id,image.wires,++serial);
      const stats={searches:0,lookups:0,search:"off"};
      const had=!!path.link,start=path.extensions;
      if(old){
        roots.delete(id);
        used-=1+start;
      }
      let kept=false;
      try{
        extend(path,t,round?"rounds":"clocks",stats);
        const r=answer(image,path,t,round,scalar);
        if(!r.hits[0]&&(round?r.rounds:r.elapsed)!==t)throw Error("incomplete answer");
        touch(id);
        kept=keep(path);
        if(!kept)bypassed++;
        const admission=kept?old?"resident":"admit":"bypass";
        const restored=!!old&&id!==last;
        last=id;
        prior=kept?path:null;
        const work={mode:"steward",method:"steward",admission,search:stats.search,lookups:stats.lookups,
          rounds:unit(r.rounds),steps:unit(r.steps),partial:unit(r.partial),folded:unit(r.elapsed-r.steps),
          compiled:unit(0n),skips:unit(r.copies),rows:image.cert.rows,branches:image.cert.branches,
          intervals:path.extensions,built:path.extensions-start,tail:path.tail,comparisons:r.comparisons,
          probes:r.probes,joined:!had&&!!path.link,shared:r.hops>0,restored,retained:used,evicted:dropped-before+Number(!!old&&!kept),
          interior:path.link?.kind==="interior",hops:r.hops,depth:path.depth,searches:stats.searches,
          reusedClocks:unit(r.hops?r.elapsed-path.end.clocks:0n),cuts:0,replays:0,groups:1,switches:0};
        return {states:[r.state],elapsed:unit(r.elapsed),hits:r.hits,counts:r.counts.map(unit),work};
      }finally{
        if(!kept){
          if(path.link)path.link.donor.pins--;
          if(old)dropped++;
          prior=null;
        }
      }
    }
    function info(){
      const p=prior;
      const totals=a=>({rounds:a.rounds,clocks:a.clocks,counts:a.counts.slice()});
      const join=p?.link?{source:totals(p.end),donor:totals(p.link.at),state:structuredClone(p.end.state),
        kind:p.link.kind,id:p.link.donor.serial}:null;
      const graph=Array.from(roots.values(),x=>({id:x.serial,parent:x.link?.donor.serial??null,
        depth:x.depth,pins:x.pins,slots:x.extensions+1,tail:x.tail,frequency:freq(x)}));
      return {id:p?.serial??null,depth:p?.depth||0,intervals:p?.extensions||0,tail:p?.tail||null,
        points:p?.points.length||0,roots:roots.size,retained:used,capacity,dropped,graph,join,
        cycle:p?.cycle?{...p.cycle}:null,scans,hits,bypassed,disabled,wait,keys:recent.size};
    }
    return {ask,info,retained:()=>used};
  }
  return {index};
})();
if(typeof module!=="undefined")module.exports=StewardGraph;
