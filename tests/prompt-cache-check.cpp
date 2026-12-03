#include "prompt_cache.h"
#include <cassert>
#include <iostream>
#include <vector>

struct Memory {
    int lo=0,hi=7,trim=-1,resets=0;
    bool trimOk=true,trimEffective=true;
    int first() const {return lo;}
    int last() const {return hi;}
    bool trimFrom(int n){trim=n;if(trimOk&&trimEffective)hi=n-1;return trimOk;}
    void reset(){++resets;lo=hi=-1;}
};
int main(){
    using V=std::vector<int>;
    using lastlight::prepare_prompt_cache;
    const V old{1,2,3,4};
    auto check=[&](V next, Memory m, bool eligible, std::size_t expected){
        assert(prepare_prompt_cache(old,next,m,eligible)==expected);
        if(expected){assert(m.resets==0&&m.trim==static_cast<int>(expected)&&m.hi==static_cast<int>(expected)-1);}
        else{assert(m.resets==1&&m.lo==-1&&m.hi==-1);}
    };
    check(old,Memory{},true,3); // repeat: recalculate final prompt token
    check({1,2,3,9},Memory{},true,3); // changed suffix
    check({1,2,9,4},Memory{},true,2); // changed reference/context
    check({1,2},Memory{},true,1); // shorter prompt
    check({1,2,3,4,5},Memory{},true,4); // longer prompt
    check({9,2,3,4},Memory{},true,0); // unrelated
    check({},Memory{},true,0);
    check({1},Memory{},true,0);
    check(old,Memory{},false,0); // unsupported model
    Memory missing;missing.lo=-1;missing.hi=-1;check(old,missing,true,0);
    Memory partial;partial.hi=1;check(old,partial,true,0);
    Memory window;window.lo=1;check(old,window,true,0);
    Memory fail;fail.trimOk=false;check(old,fail,true,0);
    Memory ineffective;ineffective.trimEffective=false;check(old,ineffective,true,0);
    Memory empty;assert(prepare_prompt_cache(V{},old,empty,true)==0&&empty.resets==1);
    std::cout<<"15 prompt-cache checks passed\n";
}
