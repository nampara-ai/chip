#include "calendar.hpp"
#include <cstdio>
#include <exception>

namespace {
using strata::require;
using std::uint32_t;
using std::vector;
using std::int32_t;
template<class T>
vector<T> receive(uint32_t n){
    vector<T> words(n);
    if(n)require(std::fread(words.data(),sizeof(T),n,stdin)==n);
    return words;
}
}
int main(){
    try{
        int accepted=0,rejected=0;
        uint32_t header[3];
        while(std::fread(header,1,sizeof header,stdin)==sizeof header){
            require(header[0]<=1&&header[1]<=(1u<<28)&&header[2]<=(1u<<20));
            const auto bytes=receive<unsigned char>(header[1]);
            const auto input=receive<int32_t>(header[2]);
            const auto expected=receive<int32_t>(header[0]?header[2]:0);
            try{
                require(bytes.size()>=sizeof source&&!std::memcmp(bytes.data(),source,sizeof source));
                strata::Engine engine({bytes.data()+sizeof source,bytes.size()-sizeof source});
                require(engine.packet.size()==input.size());
                engine.packet=input;
                engine.run();
                if(!header[0]||engine.packet!=expected)throw std::runtime_error("mismatch");
                accepted++;
            }catch(const std::invalid_argument&){
                if(header[0])throw;
                rejected++;
            }
        }
        require(std::feof(stdin)&&accepted&&rejected);
        std::printf("%d %d\n",accepted,rejected);
        return 0;
    }catch(const std::exception& error){
        std::fprintf(stderr,"%s\n",error.what());
        return 1;
    }
}
