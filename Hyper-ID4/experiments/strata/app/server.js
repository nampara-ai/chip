"use strict";
const http=require("node:http");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {randomUUID}=require("node:crypto");
const {isDeepStrictEqual}=require("node:util");
const {compile}=require("../web/strata.js");
const scenes=require("./scenarios.js");

function check(condition,message){
  if(!condition)throw RangeError(message);
}

function session(name){
  check(typeof name==="string"&&Object.hasOwn(scenes,name),"Unknown simulation");
  const scene=scenes[name]();
  const limit=name==="cascade"?10n**18n:1000000n;
  const plan=compile(scene.spec);
  let revision=0,active=0;
  const initial={state:plan.initial(),label:"Start",hit:null};
  const lines=[[initial]];
  const branch=()=>lines[active];
  const head=()=>branch().at(-1);
  function summary({state}){
    const terminal=state.parts[2];
    if(name==="cascade")return {t:state.t,completed:state.parts.at(-1).pulses,waiting:state.parts.filter(p=>p.q===1).length,rejected:state.parts[0].pulses};
    const total=values=>values.reduce((x,y)=>x+y,0n);
    return {
      t:state.t,
      completed:total(terminal.shipped),
      waiting:state.parts.reduce((s,p)=>s+(Array.isArray(p.q)?p.q.reduce((a,b)=>a+b,0):0),0),
      rejected:state.parts.reduce((s,p)=>s+(p.blocked?total(p.blocked):0n),0n)
    };
  }
  function view(checked=false){
    const {state,hit,label,dt,watch,cuts,work}=head();
    return {name,revision,active,state,hit,label,dt,watch,cuts,work,checked,limit,
      undo:branch().length>1,lines:lines.map(line=>summary(line.at(-1)))};
  }
  function append(next){
    branch().push(next);
    if(branch().length>257)branch().shift();
  }
  function run(cmd){
    check(cmd.revision===revision,"Stale request. Reload to start a fresh session.");
    const {state}=head();
    switch(cmd.op){
      case "advance":{
        const {watch=null}=cmd;
        check(Number.isSafeInteger(cmd.dt)||typeof cmd.dt==="string"&&/^[1-9][0-9]{0,18}$/.test(cmd.dt),"Enter a whole number of ticks.");
        const dt=BigInt(cmd.dt);
        check(dt>=1n&&dt<=limit,"Choose 1 to "+limit.toLocaleString("en-US")+" ticks.");
        const r=plan.advance(state,dt,watch);
        const elapsed=r.state.t-state.t;
        const work={elapsed,route:r.work.route,skipped:r.work.skipped,cuts:r.work.cuts??null,
          replay:elapsed<=4096n,clocks:r.state.clocks-state.clocks,calls:r.state.calls-state.calls};
        append({state:r.state,hit:r.hit,dt,watch,cuts:work.cuts,work,label:watch?"Search":"Advance"});
        break;
      }
      case "edit":{
        const {target,action}=cmd;
        const next=plan.edit(state,target,action);
        append({state:next,hit:null,label:scene.labels[target]+" · "+action.op});
        break;
      }
      case "undo":
        check(branch().length>1,"No earlier action on this branch");
        branch().pop();
        break;
      case "fork":
        check(lines.length<8,"Eight branches are open. Restart to clear them.");
        lines.push(branch().slice());
        active=lines.length-1;
        break;
      case "select":
        check(Number.isInteger(cmd.line)&&cmd.line>=0&&cmd.line<lines.length,"Unknown branch");
        active=cmd.line;
        break;
      case "verify":{
        const {dt,watch,hit,work}=head();
        check(dt&&branch().length>1,"Advance or search before checking");
        check(work.replay,"Direct replay covers up to 4,096 elapsed ticks.");
        const result=plan.direct(branch().at(-2).state,work.elapsed,watch);
        check(isDeepStrictEqual(result.state,state)&&isDeepStrictEqual(result.hit,hit),"Direct replay mismatch");
        return view(true);
      }
      default:throw RangeError("Unknown operation");
    }
    revision++;
    return view();
  }
  return {scene,run,view};
}

function server(){
  const sessions=new Map();
  const files=new Map([["/","index.html","text/html"],["/style.css","style.css","text/css"],["/desk.js","desk.js","text/javascript"]]
    .map(([url,file,type])=>[url,[type,readFileSync(join(__dirname,file))]]));
  return http.createServer(async(req,res)=>{
    const send=(code,type,body)=>{
      res.writeHead(code,{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store",
        "X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'"});
      res.end(body);
    };
    const json=(code,x)=>send(code,"application/json",JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v));
    const host="127.0.0.1:"+req.socket.localPort;
    if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=="http://"+host)return json(403,{error:"Use the local URL"});
    if(req.method==="GET"&&files.has(req.url))return send(200,...files.get(req.url));
    if(req.method!=="POST"||req.url!=="/api")return json(404,{error:"Unknown path"});
    if(req.headers["content-type"]!=="application/json")return json(415,{error:"Expected JSON"});
    try{
      let input="";
      req.setEncoding("utf8");
      for await(const chunk of req){
        input+=chunk;
        check(input.length<=4096,"Request too large");
      }
      const cmd=JSON.parse(input);
      if(cmd.op==="open"){
        const model=session(cmd.name),id=randomUUID();
        if(sessions.size===16)sessions.delete(sessions.keys().next().value);
        sessions.set(id,model);
        return json(200,{id,scene:model.scene,...model.view()});
      }
      const model=sessions.get(cmd.id);
      check(model,"Session expired. Reload to restart.");
      const output=model.run(cmd);
      sessions.delete(cmd.id);
      sessions.set(cmd.id,model);
      json(200,output);
    }catch(e){json(400,{error:e.message})}
  });
}

if(require.main===module){
  const port=Number(process.argv[2]??8787);
  const app=server();
  app.listen(port,"127.0.0.1",()=>console.log("Strata at http://127.0.0.1:"+app.address().port+"/"));
}
module.exports={server,session};
