#pragma once
#include <cstddef>
#include <vector>

namespace lastlight {
// Match exact token IDs, never the rendered text. Recompute at least the final
// token of the new prompt to obtain fresh logits for the next generated token.
template<class Token>
std::size_t shared_prompt_prefix(const std::vector<Token>& previous, const std::vector<Token>& next) {
    std::size_t n=0;
    while(n<previous.size() && n+1<next.size() && previous[n]==next[n]) ++n;
    return n;
}

// Memory adapter is deliberately small so invalidation is independently testable.
// No cached suffix (including generated tokens) is retained for the next answer.
template<class Token, class Memory>
std::size_t prepare_prompt_cache(const std::vector<Token>& previous, const std::vector<Token>& next, Memory& mem, bool eligible) {
    const auto n=eligible?shared_prompt_prefix(previous,next):0;
    if(n>0 && mem.first()==0 && mem.last()>=static_cast<int>(previous.size())-1 &&
       mem.trimFrom(static_cast<int>(n)) && mem.first()==0 && mem.last()==static_cast<int>(n)-1) return n;
    mem.reset();
    return 0;
}
}
