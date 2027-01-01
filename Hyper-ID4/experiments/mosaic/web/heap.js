"use strict";
function heap(n){
  const items=[],pos=new Int32Array(n).fill(-1);
  function place(k,item){
    items[k]=item;pos[item.id]=k;
  }
  function remove(id){
    let k=pos[id];
    if(k<0)return;
    pos[id]=-1;
    const x=items.pop();
    if(k===items.length)return;
    for(;;){
      let i=2*k+1;
      if(i>=items.length)break;
      if(i+1<items.length&&items[i+1].t<items[i].t)i++;
      if(x.t<=items[i].t)break;
      place(k,items[i]);k=i;
    }
    up(k,x);
  }
  function up(k,x){
    while(k){
      const i=(k-1)>>1;
      if(items[i].t<=x.t)break;
      place(k,items[i]);k=i;
    }
    place(k,x);
  }
  function add(x){
    remove(x.id);
    up(items.length,x);
  }
  function pop(){
    const x=items[0];
    remove(x.id);
    return x;
  }
  return {add,pop,remove,peek:()=>items[0]};
}
module.exports={heap};
