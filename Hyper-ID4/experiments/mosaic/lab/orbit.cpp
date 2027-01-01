#define main() control_entry(){
#include "control.cpp"
#undef main
  return 0;
}

constexpr int maxNodes=8,maxTime=1000000,maxChecks=8191;
struct Snapshot {
  int q,age,rounds,pulses;
  array<int,16> x;
};
struct Checkpoint {
  int time;
  array<Snapshot,maxNodes> nodes;
  array<int,4096> counts;
  void save(int t,const State& s){
    time=t;
    copy(s.counts.begin(),s.counts.end(),counts.begin());
    for(size_t i=0;i<s.nodes.size();i++){
      const auto& u=s.nodes[i];
      nodes[i]={u.q,t-u.since,u.rounds,u.pulses,u.x};
    }
  }
  bool matches(int t,const State& s,const array<int,maxNodes>& periods) const{
    for(size_t i=0;i<s.nodes.size();i++){
      const auto& a=nodes[i];
      const auto& u=s.nodes[i];
      if(a.q!=u.q||a.age!=t-u.since)return false;
      if(periods[i]>1&&(u.pulses-a.pulses)%periods[i])return false;
      if(!equal(u.x.begin(),u.x.begin()+u.width,a.x.begin()))return false;
    }
    return true;
  }
  int skip(int t,int end,State& s) const{
    const int span=t-time,copies=(end-t)/span,elapsed=copies*span;
    for(size_t i=0;i<s.nodes.size();i++){
      auto& u=s.nodes[i];
      u.since+=elapsed;
      u.due+=elapsed;
      u.rounds+=copies*(u.rounds-nodes[i].rounds);
      u.pulses+=copies*(u.pulses-nodes[i].pulses);
    }
    for(size_t j=0;j<s.counts.size();j++)s.counts[j]+=copies*(s.counts[j]-counts[j]);
    return elapsed;
  }
};
struct Orbit {
  Trial trial;
  array<int,maxNodes> periods;
  void read(){
    trial.read();
    auto& nodes=trial.initial.nodes;
    require(nodes.size()<=maxNodes&&trial.end<=maxTime);
    for(auto& u:nodes){
      require(!u.cell());
      u.sinks[Pulse]=Outlet{};
    }
    periods.fill(1);
    for(size_t j=0;j<trial.wires.size();j++){
      const Wire& w=trial.wires[j];
      nodes[w.from].sinks[Pulse].attach(int(j));
      int& p=periods[w.from];
      const int64_t l=int64_t(p/gcd(p,w.every))*w.every;
      p=int(min<int64_t>(l,trial.end+1));
    }
  }
  int advance(State& s) const{
    Checkpoint point;
    point.save(0,s);
    int skipped=0,checked=0;
    Batch batch;
    const int end=trial.end;
    for(;;){
      int t=end+1;
      for(const auto& u:s.nodes)t=min(t,u.due);
      if(t>end)break;
      for(auto& u:s.nodes)if(u.due==t)u.step(t,batch);
      int k=0;
      for(;;){
        Word mask=batch.masks[k];
        batch.masks[k]=0;
        for(;mask;mask&=mask-1){
          const int j=64*k+__builtin_ctzll(mask);
          const auto& w=trial.wires[j];
          if(w.every>1&&(s.nodes[w.from].pulses+w.phase)%w.every)continue;
          s.counts[j]++;
          s.nodes[w.to].apply(w,t);
        }
        if(!batch.high)break;
        k=__builtin_ctzll(batch.high);
        batch.high&=batch.high-1;
      }
      if(checked<maxChecks&&t<end){
        checked++;
        if(point.matches(t,s,periods)){
          skipped=point.skip(t,end,s);
          checked=maxChecks;
        }else if((checked&(checked+1))==0&&checked<maxChecks)point.save(t,s);
      }
    }
    for(auto& u:s.nodes)u.age=end-u.since;
    return skipped;
  }
};
int main(){
  try{
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    Orbit engine;
    engine.read();
    const auto& trial=engine.trial;
    State warm=trial.initial;
    const int skipped=engine.advance(warm);
    const auto reference=trial.fields(warm);
    array<int64_t,9> samples{};
    for(auto& ns:samples){
      State s=trial.initial;
      const auto start=chrono::steady_clock::now();
      atomic_signal_fence(memory_order_seq_cst);
      const int jump=engine.advance(s);
      atomic_signal_fence(memory_order_seq_cst);
      const auto stop=chrono::steady_clock::now();
      ns=chrono::duration_cast<chrono::nanoseconds>(stop-start).count();
      if(ns<=0||jump!=skipped||trial.fields(s)!=reference)throw runtime_error("inconsistent orbit trial");
    }
    for(const auto ns:samples)cout<<ns<<' ';
    for(size_t i=0;i<reference.size();i++)cout<<(i?" ":"")<<reference[i];
    cout<<'\n';
    cerr<<skipped<<'\n';
  }catch(const exception& e){
    cerr<<e.what()<<'\n';
    return 1;
  }
}
