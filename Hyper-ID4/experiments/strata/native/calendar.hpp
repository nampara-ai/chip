#pragma once
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstring>
#include <limits>
#include <numeric>
#include <stdexcept>
#include <vector>
#include "verified.h"

namespace strata {
using Count=std::uint64_t;
using Digit=std::uint8_t;
using std::vector;
using std::min;
constexpr int limit=1000000000;
constexpr int maxCuts=5000000;
constexpr int maxChecks=65535;
constexpr int header=12;
constexpr int never=std::numeric_limits<int>::max();
constexpr int scanLimit=16;
static_assert(sizeof verified==7+256);

inline void require(bool expected){
    if(!expected)throw std::invalid_argument("invalid native packet");
}
struct Reader {
    const unsigned char* p;
    std::size_t left;
    int next(int lower,int upper){
        require(left>=sizeof(std::int32_t));
        std::int32_t v;
        std::memcpy(&v,p,sizeof v);
        left-=sizeof v;
        p+=sizeof v;
        require(lower<=v&&v<=upper);
        return v;
    }
};
enum Signal {Shipped,Blocked,Full,Pulse};
enum Action {Feed,Pack,Deliver,Jump,Add,Xor,Set};
struct Wire {
    int from,to,signal,op,index,value,every;
};
struct Outlet {
    Count mask=0;
    vector<int> rest;
    void add(int j){
        if(j<64)mask|=Count(1)<<j;
        else rest.push_back(j);
    }
};
struct Batch {
    std::array<Count,64> words{};
    Count high=0;
    void mark(const Outlet& out){
        words[0]|=out.mask;
        for(int j:out.rest){
            words[j>>6]|=Count(1)<<(j&63);
            high|=Count(1)<<(j>>6);
        }
    }
};
struct Row {
    int delay,next,emit;
    vector<Digit> matrix;
};
struct Station {
    int dock=0,width=0,start=0,lanes=0,mod=1;
    std::array<Outlet,4> output;
    vector<Row> rows;
};
struct Lane {
    int period,capacity,depth;
    int cost(int q) const{
        int result=verified[7+((capacity&15)<<4)+(q&15)];
        for(int i=4;i<4*depth;i+=4)result+=verified[7+(((capacity>>i)&15)<<4)+((q>>i)&15)];
        return result;
    }
};
struct Register {
    int q=0,due=0;
    std::array<Digit,16> x{};
    int pulses=0,rounds=0,bus=0,dock=0,idle=0,packing=0;
};
struct Queue {
    int next=0,stock=0,enabled=0,shipped=0;
    Count blocked=0;
};
struct State {
    vector<Register> nodes;
    vector<Queue> lanes;
    vector<int> deliveries;
    Count calls=0,clocks=0;
};
struct Calendar {
    int base=0;
    std::array<int,1024> times{};
    void reset(const State& state){
        const int n=int(state.nodes.size());
        if(n<=scanLimit)return;
        base=1;
        while(base<n)base*=2;
        for(int i=0;i<base;i++)times[base+i]=i<n?state.nodes[i].due:never;
        for(int i=base-1;i;i--)times[i]=min(times[i*2],times[i*2+1]);
    }
    void change(int id,int value){
        if(!base)return;
        int k=base+id;
        times[k]=value;
        while((k>>=1)!=0){
            const int best=min(times[k*2],times[k*2+1]);
            if(best==times[k])break;
            times[k]=best;
        }
    }
    int earliest(const State& s) const{
        if(base)return times[1];
        int next=never;
        for(const auto& u:s.nodes)next=min(next,u.due);
        return next;
    }
    int owner(int t) const{
        int k=1;
        while(k<base)k=2*k+int(times[k*2]!=t);
        return k-base;
    }
};
struct Engine {
    vector<Station> graph;
    vector<Lane> lanes;
    vector<Wire> wires;
    vector<int> phase;
    State s,last;
    Calendar calendar;
    vector<std::int32_t> packet;
    int watch=-1,event=0,hits=0,stamp=0;
    bool found=false;
    explicit Engine(Reader src){
        const int n=src.next(1,512),m=src.next(0,4096);
        graph.resize(n);
        int size=header+m;
        for(auto& u:graph){
            u.dock=src.next(0,limit);
            if(u.dock){
                u.lanes=src.next(1,16);
                u.start=int(lanes.size());
                for(int j=0;j<u.lanes;j++){
                    const int p=src.next(1,limit),cap=src.next(1,65535);
                    lanes.push_back({p,cap,1+(cap>15)+(cap>255)+(cap>4095)});
                }
                size+=5+6*u.lanes;
            }else{
                const int width=u.width=src.next(0,16),rows=src.next(1,256);
                u.rows.resize(rows);
                for(auto& r:u.rows){
                    r.delay=src.next(1,limit);
                    r.next=src.next(0,rows-1);
                    r.emit=src.next(0,1);
                    r.matrix.resize(width*(width+1));
                    for(auto& b:r.matrix)b=Digit(src.next(0,15));
                }
                size+=4+width;
            }
        }
        wires.resize(m);
        phase.resize(m);
        for(int j=0;j<m;j++){
            auto& w=wires[j];
            w.from=src.next(0,n-1);
            w.to=src.next(0,n-1);
            auto& a=graph[w.from];
            const auto& b=graph[w.to];
            w.signal=a.dock?src.next(Shipped,Full):src.next(Pulse,Pulse);
            w.op=b.dock?src.next(Feed,Deliver):src.next(Jump,Set);
            w.index=src.next(0,w.op==Jump||w.op==Pack?0:(b.dock?b.lanes:b.width)-1);
            w.value=src.next(0,w.op==Jump?int(b.rows.size())-1:b.dock?(w.op==Deliver?0:1):15);
            w.every=src.next(1,a.dock?1:limit);
            const auto lcm=Count(a.mod/std::gcd(a.mod,w.every))*Count(w.every);
            a.mod=int(min(lcm,Count(limit+1)));
            a.output[w.signal].add(j);
        }
        require(!src.left);
        packet.resize(size);
        s.nodes.resize(n);
        s.lanes.resize(lanes.size());
        s.deliveries.resize(m);
    }
    int input(){
        auto* p=packet.data();
        auto read=[](int x,int lo,int hi){require(x>=lo&&x<=hi);return x;};
        const int end=read(p[0],0,limit);
        read(p[1],0,1);
        watch=read(p[2],-1,int(graph.size())-1);
        event=read(p[3],Shipped,Pulse);
        if(watch>=0)require((event==Pulse)==(!graph[watch].dock));
        hits=0;found=false;
        s.calls=0;s.clocks=0;
        p+=header;
        for(std::size_t j=0;j<wires.size();j++){
            phase[j]=read(*p++,0,wires[j].every-1);
            s.deliveries[j]=0;
        }
        for(std::size_t i=0;i<graph.size();i++){
            const auto& u=graph[i];auto& x=s.nodes[i];
            x=Register{};
            if(u.dock){
                x.q=read(p[0],0,u.lanes-1);
                x.bus=read(p[1],0,15);
                x.packing=read(p[2],0,1);
                x.due=x.dock=read(p[3],1,u.dock);
                p+=5;
                for(int j=u.start;j<u.start+u.lanes;j++,p+=6){
                    auto& y=s.lanes[j];const auto& l=lanes[j];
                    y=Queue{};
                    y.stock=read(p[0],0,l.capacity);
                    y.enabled=read(p[1],0,1);
                    y.next=read(p[2],1,l.period);
                    x.due=min(x.due,y.next);
                }
            }else{
                x.q=read(p[0],0,int(u.rows.size())-1);
                const int wait=u.rows[x.q].delay;
                x.due=wait-read(p[1],0,wait-1);
                p+=4;
                for(int j=0;j<u.width;j++)x.x[j]=Digit(read(*p++,0,15));
            }
        }
        require(p==packet.data()+packet.size());
        return end;
    }
    void output(int t,int cuts,int skips,int checks){
        auto* p=packet.data();
        auto wide=[](int* q,Count x){q[0]=int(x&0x7fffffff);q[1]=int(x>>31);};
        p[0]=t;p[1]=found;p[2]=hits;p[3]=cuts;p[4]=skips;p[5]=checks;
        wide(p+6,s.calls);wide(p+8,s.clocks);
        p+=header;
        for(int n:s.deliveries)*p++=n;
        for(std::size_t i=0;i<graph.size();i++){
            const auto& u=graph[i];const auto& x=s.nodes[i];
            p[0]=x.q;
            if(u.dock){
                p[1]=x.bus;p[2]=x.packing;p[4]=x.idle;
                p+=5;
                for(int j=u.start;j<u.start+u.lanes;j++,p+=6){
                    const auto& y=s.lanes[j];
                    p[0]=y.stock;p[1]=y.enabled;p[3]=y.shipped;
                    wide(p+4,y.blocked);
                }
            }else{
                p[1]=u.rows[x.q].delay-(x.due-t);
                p[2]=x.rounds;p[3]=x.pulses;
                p+=4;
                for(int j=0;j<u.width;j++)*p++=x.x[j];
            }
        }
        require(p==packet.data()+packet.size());
    }
    void emit(int id,int kind,int mask,Batch& batch){
        if(id==watch&&event==kind){
            hits=mask;found=true;
        }
        batch.mark(graph[id].output[kind]);
    }
    static int potential(int x){return (x>>4)+(x>>8)+(x>>12);}
    void service(int id,int t,Batch& batch){
        auto& x=s.nodes[id];const auto& u=graph[id];
        const bool serving=x.dock==t;
        int selected=-1,blocked=0,full=0;
        int calls=0,clocks=0;
        if(serving){
            x.dock+=u.dock;
            x.bus^=8;
            calls=1+u.lanes;
            clocks=int(verified[0])+u.lanes*verified[1];
            if(x.packing){
                int j=x.q;
                do{
                    auto& y=s.lanes[u.start+j];
                    if(y.stock){
                        selected=j;y.shipped++;
                        x.q=j+1==u.lanes?0:j+1;
                        clocks+=verified[2];
                        emit(id,Shipped,1<<j,batch);
                        break;
                    }
                    if(++j==u.lanes)j=0;
                }while(j!=x.q);
                if(selected<0)x.idle++;
            }
        }
        x.due=x.dock;
        for(int j=0;j<u.lanes;j++){
            const auto& a=lanes[u.start+j];auto& y=s.lanes[u.start+j];
            const int before=y.stock;
            const bool arriving=y.next==t;
            const bool taken=j==selected;
            if(serving||arriving){
                calls+=a.depth;
                clocks+=a.cost(before);
            }
            if(taken)y.stock--;
            if(arriving){
                y.next+=a.period;
                x.bus=(x.bus+2*j+1)&15;
                if(y.enabled){
                    if(y.stock==a.capacity){
                        blocked|=1<<j;y.blocked++;
                    }else if(++y.stock==a.capacity&&before<a.capacity)full|=1<<j;
                }
                calls+=3+a.depth;
                clocks+=verified[0]+verified[3]+verified[4]+a.cost(y.stock);
            }
            if(taken||arriving){
                calls+=a.depth;
                clocks+=a.depth*verified[5]+(potential(before)-potential(y.stock))*verified[6];
            }
            x.due=min(x.due,y.next);
        }
        if(blocked)emit(id,Blocked,blocked,batch);
        if(full)emit(id,Full,full,batch);
        s.calls+=Count(calls);s.clocks+=Count(clocks);
    }
    void advanceNode(int id,int t,Batch& batch){
        const auto& u=graph[id];auto& x=s.nodes[id];
        if(u.dock)service(id,t,batch);
        else{
            const auto& r=u.rows[x.q];
            std::array<Digit,16> result{};
            const auto* a=r.matrix.data();
            for(int i=0;i<u.width;i++){
                int y=0;
                for(int j=0;j<u.width;j++)y+=(*a++)*x.x[j];
                result[i]=Digit((y+*a++)&15);
            }
            x.x=result;
            x.rounds++;
            if(r.emit){
                x.pulses++;
                emit(id,Pulse,0,batch);
            }
            x.q=r.next;
            x.due=t+u.rows[x.q].delay;
        }
        calendar.change(id,x.due);
    }
    void deliver(int j,int t){
        const auto& w=wires[j];
        if(w.every>1&&(s.nodes[w.from].pulses+phase[j])%w.every)return;
        s.deliveries[j]++;
        auto& x=s.nodes[w.to];const auto& u=graph[w.to];
        const int k=w.index;
        switch(w.op){
            case Feed:s.lanes[u.start+k].enabled=w.value;break;
            case Pack:x.packing=w.value;break;
            case Deliver:{
                auto& y=s.lanes[u.start+k];
                if(y.stock==lanes[u.start+k].capacity)y.blocked++;else y.stock++;
                break;
            }
            case Jump:
                x.q=w.value;x.due=t+u.rows[x.q].delay;
                calendar.change(w.to,x.due);
                break;
            case Add:x.x[k]=Digit((x.x[k]+w.value)&15);break;
            case Xor:x.x[k]^=Digit(w.value);break;
            case Set:x.x[k]=Digit(w.value);break;
        }
    }
    void boundary(int t,Batch& batch){
        if(calendar.base){
            do{advanceNode(calendar.owner(t),t,batch);}while(calendar.times[1]==t);
        }else{
            for(int i=0,n=int(graph.size());i<n;i++)if(s.nodes[i].due==t)advanceNode(i,t,batch);
        }
        int block=0;
        for(;;){
            auto bits=batch.words[block];
            batch.words[block]=0;
            for(;bits;bits&=bits-1)deliver((block<<6)+__builtin_ctzll(bits),t);
            if(!batch.high)break;
            block=__builtin_ctzll(batch.high);
            batch.high&=batch.high-1;
        }
    }
    bool matches(int delta) const{
        for(std::size_t i=0;i<graph.size();i++){
            const auto& x=s.nodes[i];const auto& y=last.nodes[i];
            if(x.q!=y.q||x.due-y.due!=delta)return false;
            const auto& u=graph[i];
            if(u.dock){
                if(x.packing!=y.packing||x.bus!=y.bus||x.dock-y.dock!=delta)return false;
            }else if((u.mod>1&&(x.pulses-y.pulses)%u.mod)||x.x!=y.x)return false;
        }
        for(std::size_t i=0;i<lanes.size();i++){
            const auto& x=s.lanes[i];const auto& y=last.lanes[i];
            if(x.stock!=y.stock||x.enabled!=y.enabled||x.next-y.next!=delta)return false;
        }
        return true;
    }
    void skip(int period,int copies){
        const int delta=period*copies;
        for(std::size_t i=0;i<graph.size();i++){
            auto& x=s.nodes[i];const auto& y=last.nodes[i];
            x.due+=delta;
            if(graph[i].dock)x.dock+=delta;
            x.idle+=(x.idle-y.idle)*copies;
            x.rounds+=(x.rounds-y.rounds)*copies;
            x.pulses+=(x.pulses-y.pulses)*copies;
        }
        for(std::size_t i=0;i<lanes.size();i++){
            auto& x=s.lanes[i];const auto& y=last.lanes[i];
            x.next+=delta;
            x.shipped+=(x.shipped-y.shipped)*copies;
            x.blocked+=(x.blocked-y.blocked)*copies;
        }
        for(std::size_t i=0;i<wires.size();i++)s.deliveries[i]+=(s.deliveries[i]-last.deliveries[i])*copies;
        s.calls+=(s.calls-last.calls)*copies;
        s.clocks+=(s.clocks-last.clocks)*copies;
        calendar.reset(s);
    }
    void run(){
        const int end=input();
        bool search=packet[1];
        int cuts=0,skips=0,checks=0,stop=end;
        packet[10]=0;packet[11]=0;
        Batch batch;
        calendar.reset(s);
        if(search){last=s;stamp=0;}
        for(;;){
            const int t=calendar.earliest(s);
            if(t>end)break;
            if(++cuts>maxCuts)throw std::range_error("native event budget exhausted");
            boundary(t,batch);
            if(found){stop=t;break;}
            if(search){
                checks++;
                if(matches(t-stamp)){
                    const int period=t-stamp,copies=(end-t)/period;
                    packet[10]=period;packet[11]=stamp;
                    skips=period*copies;
                    if(copies)skip(period,copies);
                    search=false;
                }else if(checks==maxChecks)search=false;
                else if((checks&(checks+1))==0){last=s;stamp=t;}
            }
        }
        output(stop,cuts,skips,checks);
    }
};
}
