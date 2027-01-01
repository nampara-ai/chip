#include <algorithm>
#include <array>
#include <atomic>
#include <charconv>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <numeric>
#include <stdexcept>
#include <string>
#include <vector>

using namespace std;
using Word=uint64_t;
constexpr int limit=1000000000;
enum Signal {Shipped,Blocked,Full,Pulse};
enum Action {Feed,Pack,Deliver,Jump,Add,Xor,Set};

void require(bool ok){
  if(!ok)throw invalid_argument("invalid control input");
}
string token(){
  string s;
  require(bool(cin>>s));
  return s;
}
int number(int low,int high){
  const string s=token();
  int x=0;
  const auto parse=from_chars(s.data(),s.data()+s.size(),x);
  require(parse.ec==errc()&&parse.ptr==s.data()+s.size()&&low<=x&&x<=high);
  return x;
}
struct Timer {
  int period,next;
  void read(){
    period=number(1,limit);
    next=period-number(0,period-1);
  }
};
struct Lane:Timer {
  int capacity,q=0,shipped=0;
  Word blocked=0;
  bool enabled=true;
};
struct Row {
  int next,delay,emit;
  vector<uint8_t> matrix;
};
struct Wire {
  int from,to,index,value,every,phase;
  Action op;
  Signal event;
};
struct Outlet {
  Word first=0;
  vector<int> rest;
  void attach(int i){
    if(i<64)first|=Word(1)<<i;
    else rest.push_back(i);
  }
};
struct Batch {
  array<Word,64> masks{};
  Word high=0;
  void send(const Outlet& out){
    masks[0]|=out.first;
    for(const int i:out.rest){
      masks[i/64]|=Word(1)<<(i%64);
      high|=Word(1)<<(i/64);
    }
  }
};
struct Node {
  int due=0;
  Timer dock{};
  int turn=0,bus=0,idle=0;
  bool packing=true;
  vector<Lane> lanes;
  int width=0,q=0,since=0,age=0,rounds=0,pulses=0;
  array<int,16> x{};
  vector<Row> rows;
  array<Outlet,4> sinks{};
  bool cell() const{return !lanes.empty();}
  void read(){
    const string type=token();
    if(type=="C"){
      dock.read();
      due=dock.next;
      lanes.resize(number(1,16));
      for(auto& a:lanes){
        a.read();
        a.capacity=number(1,65535);
        due=min(due,a.next);
      }
    }else{
      require(type=="M");
      width=number(0,16);
      const int n=number(1,256);
      rows.resize(n);
      for(auto& r:rows){
        r.next=number(0,n-1);
        r.delay=number(1,limit);
        r.emit=number(0,1);
        r.matrix.resize(width*(width+1));
        for(auto& v:r.matrix)v=number(0,15);
      }
      due=rows[0].delay;
    }
  }
  void service(int t,Batch& batch){
    int served=-1;
    const int n=int(lanes.size());
    if(dock.next==t){
      dock.next+=dock.period;
      bus^=8;
      if(packing){
        int i=turn;
        do{
          auto& a=lanes[i];
          if(a.q){
            a.q--;
            a.shipped++;
            served=i;
            turn=i+1==n?0:i+1;
            batch.send(sinks[Shipped]);
            break;
          }
          if(++i==n)i=0;
        }while(i!=turn);
        if(served<0)idle++;
      }
    }
    due=dock.next;
    for(int i=0;i<n;i++){
      auto& a=lanes[i];
      if(a.next==t){
        a.next+=a.period;
        bus=(bus+2*i+1)&15;
        if(a.enabled){
          if(a.q==a.capacity){
            a.blocked++;
            batch.send(sinks[Blocked]);
          }else if(++a.q==a.capacity&&served!=i)batch.send(sinks[Full]);
        }
      }
      due=min(due,a.next);
    }
  }
  void step(int t,Batch& batch){
    const Row& r=rows[q];
    array<int,16> y{};
    const auto* m=r.matrix.data();
    for(int i=0;i<width;i++){
      int v=0;
      for(int j=0;j<width;j++)v+=x[j]*(*m++);
      y[i]=(v+(*m++))&15;
    }
    x=y;
    rounds++;
    if(r.emit){
      pulses++;
      batch.send(sinks[Pulse]);
    }
    q=r.next;
    since=t;
    due=t+rows[q].delay;
  }
  void apply(const Wire& w,int t){
    const int j=w.index,v=w.value;
    switch(w.op){
      case Pack:packing=v;break;
      case Feed:lanes[j].enabled=v;break;
      case Deliver:{
        auto& a=lanes[j];
        if(a.q<a.capacity)a.q++;
        else a.blocked++;
        break;
      }
      case Jump:q=v;since=t;due=t+rows[q].delay;break;
      case Add:x[j]=(x[j]+v)&15;break;
      case Xor:x[j]^=v;break;
      case Set:x[j]=v;break;
    }
  }
};
struct Group {
  vector<int> nodes,links;
};
struct State {
  vector<Node> nodes;
  vector<int> counts;
};
struct Trial {
  int end;
  State initial;
  vector<Wire> wires;
  vector<Group> groups;
  void read(){
    const int n=number(1,512),m=number(0,4096);
    end=number(0,limit);
    auto& nodes=initial.nodes;
    nodes.resize(n);
    for(auto& u:nodes)u.read();
    vector<int> roots(n);
    iota(roots.begin(),roots.end(),0);
    auto root=[&](int a){
      while(a!=roots[a])a=roots[a];
      return a;
    };
    wires.resize(m);
    initial.counts.resize(m);
    for(auto& w:wires){
      w.from=number(0,n-1);
      const string event=token();
      w.to=number(0,n-1);
      const string op=token();
      const Node& a=nodes[w.from];
      const Node& b=nodes[w.to];
      if(a.cell()){
        require(event=="shipped"||event=="blocked"||event=="full");
        w.event=event=="shipped"?Shipped:event=="blocked"?Blocked:Full;
      }else{
        require(event=="pulse");
        w.event=Pulse;
      }
      if(b.cell()){
        require(op=="feed"||op=="pack"||op=="deliver");
        w.op=op=="feed"?Feed:op=="pack"?Pack:Deliver;
        w.index=number(0,w.op==Pack?0:int(b.lanes.size())-1);
        w.value=number(0,w.op==Deliver?0:1);
      }else if(op=="goto"){
        w.op=Jump;
        w.index=number(0,0);
        w.value=number(0,int(b.rows.size())-1);
      }else{
        require(op=="add"||op=="xor"||op=="set");
        w.op=op=="add"?Add:op=="xor"?Xor:Set;
        w.index=number(0,b.width-1);
        w.value=number(0,15);
      }
      w.every=number(1,a.cell()?1:limit);
      w.phase=number(0,w.every-1);
      roots[root(w.from)]=root(w.to);
    }
    string extra;
    require(!(cin>>extra));
    vector<int> ids(n,-1);
    for(int i=0;i<n;i++){
      int& id=ids[root(i)];
      if(id<0){id=int(groups.size());groups.emplace_back();}
      groups[id].nodes.push_back(i);
    }
    for(int i=0;i<m;i++){
      const auto& w=wires[i];
      auto& links=groups[ids[root(w.from)]].links;
      nodes[w.from].sinks[w.event].attach(int(links.size()));
      links.push_back(i);
    }
  }
  void advance(State& s) const{
    for(const Group& g:groups){
      Batch batch;
      for(;;){
        int t=end+1;
        for(const int id:g.nodes)t=min(t,s.nodes[id].due);
        if(t>end)break;
        for(const int id:g.nodes){
          Node& u=s.nodes[id];
          if(u.due!=t)continue;
          if(u.cell())u.service(t,batch);
          else u.step(t,batch);
        }
        int k=0;
        for(;;){
          Word mask=batch.masks[k];
          batch.masks[k]=0;
          for(;mask;mask&=mask-1){
            const int j=g.links[64*k+__builtin_ctzll(mask)];
            const Wire& w=wires[j];
            if(w.every>1&&(s.nodes[w.from].pulses+w.phase)%w.every)continue;
            s.counts[j]++;
            s.nodes[w.to].apply(w,t);
          }
          if(!batch.high)break;
          k=__builtin_ctzll(batch.high);
          batch.high&=batch.high-1;
        }
      }
    }
    for(auto& u:s.nodes)if(!u.cell())u.age=end-u.since;
  }
  vector<Word> fields(const State& s) const{
    vector<Word> v(s.counts.begin(),s.counts.end());
    for(const auto& u:s.nodes){
      if(u.cell()){
        v.push_back(u.turn);v.push_back(u.bus);v.push_back(u.idle);
        for(const auto& a:u.lanes){
          v.push_back(a.q);v.push_back(a.enabled);v.push_back(a.shipped);v.push_back(a.blocked);
        }
        v.push_back(u.packing);
      }else{
        v.push_back(u.q);v.push_back(u.age);v.push_back(u.rounds);v.push_back(u.pulses);
        v.insert(v.end(),u.x.begin(),u.x.begin()+u.width);
      }
    }
    return v;
  }
};
int main(){
  try{
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    Trial trial;
    trial.read();
    State warm=trial.initial;
    trial.advance(warm);
    const auto reference=trial.fields(warm);
    array<int64_t,9> samples{};
    for(auto& ns:samples){
      State s=trial.initial;
      const auto start=chrono::steady_clock::now();
      atomic_signal_fence(memory_order_seq_cst);
      trial.advance(s);
      atomic_signal_fence(memory_order_seq_cst);
      const auto stop=chrono::steady_clock::now();
      ns=chrono::duration_cast<chrono::nanoseconds>(stop-start).count();
      if(ns<=0||trial.fields(s)!=reference)throw runtime_error("inconsistent control trial");
    }
    for(const auto ns:samples)cout<<ns<<' ';
    for(size_t i=0;i<reference.size();i++)cout<<(i?" ":"")<<reference[i];
    cout<<'\n';
  }catch(const exception& e){
    cerr<<e.what()<<'\n';
    return 1;
  }
}
