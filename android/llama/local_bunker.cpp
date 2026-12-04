#include <jni.h>
#include "llama.h"
#include "prompt_cache.h"
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <vector>
#include <utility>
#include <unistd.h>
namespace {
constexpr int PROMPT_BATCH = 256;
struct Engine {
    llama_model *model=nullptr;
    llama_context *ctx=nullptr;
    FILE *file=nullptr;
    std::atomic<bool> cancelled{false};
    std::vector<llama_token> cachedPrompt;
    void clearPrompt(bool wipe=false){cachedPrompt.clear();if(ctx)llama_memory_clear(llama_get_memory(ctx),wipe);}
    void clear(){cachedPrompt.clear();if(ctx)llama_free(ctx);ctx=nullptr;if(model)llama_model_free(model);model=nullptr;if(file)fclose(file);file=nullptr;}
    ~Engine(){clear();}
};
// Discard incomplete/failed/cancelled inference state. Commit a cache only
// after a complete answer. Cache is in process memory, never a file.
struct PromptAttempt {
    Engine &s;
    bool keep=false;
    ~PromptAttempt(){if(!keep)s.clearPrompt();}
};
struct PromptMemory {
    llama_memory_t memory;
    int first() const {return llama_memory_seq_pos_min(memory,0);}
    int last() const {return llama_memory_seq_pos_max(memory,0);}
    bool trimFrom(int n){return llama_memory_seq_rm(memory,0,n,-1);}
    void reset(){llama_memory_clear(memory,false);}
};
std::once_flag backend;
void fail(JNIEnv *e,const char *msg){if(!e->ExceptionCheck())e->ThrowNew(e->FindClass("java/io/IOException"),msg);}
Engine &engine(jlong h){if(!h)throw std::runtime_error("Model runtime unavailable");return *reinterpret_cast<Engine*>(h);}
std::string bytes(JNIEnv *e,jbyteArray a){std::string s(e->GetArrayLength(a),'\0');e->GetByteArrayRegion(a,0,s.size(),reinterpret_cast<jbyte*>(s.data()));return s;}
bool abort_eval(void *p){return static_cast<Engine*>(p)->cancelled.load();}
bool progress(float,void *p){return !abort_eval(p);}
}
extern "C" JNIEXPORT jlong JNICALL Java_com_lastlight_fieldreference_LocalBunker_createEngine(JNIEnv *e,jclass){
    try{std::call_once(backend,[]{llama_backend_init();});return reinterpret_cast<jlong>(new Engine());}catch(const std::exception &x){fail(e,x.what());return 0;}
}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_freeEngine(JNIEnv *,jclass,jlong h){delete reinterpret_cast<Engine*>(h);}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_prepare(JNIEnv *,jclass,jlong h){if(h)reinterpret_cast<Engine*>(h)->cancelled=false;}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_stop(JNIEnv *,jclass,jlong h){if(h)reinterpret_cast<Engine*>(h)->cancelled=true;}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_resetPromptCache(JNIEnv *,jclass,jlong h){if(h)reinterpret_cast<Engine*>(h)->clearPrompt(true);}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_loadModel(JNIEnv *e,jclass,jlong h,jint fd,jint threads){
    try{
        auto &s=engine(h);s.clear();if(s.cancelled)throw std::runtime_error("Stopped");
        int owned=dup(fd);if(owned<0)throw std::runtime_error("Cannot duplicate model descriptor");
        s.file=fdopen(owned,"rb");if(!s.file){close(owned);throw std::runtime_error("Cannot open model");}
        auto p=llama_model_default_params();p.n_gpu_layers=0;p.load_mode=LLAMA_LOAD_MODE_MMAP;p.progress_callback=progress;p.progress_callback_user_data=&s;
        s.model=llama_model_load_from_file_ptr(s.file,p);
        if(!s.model||s.cancelled||llama_model_has_encoder(s.model))throw std::runtime_error("Choose a compatible decoder-only GGUF instruction model");
        auto cp=llama_context_default_params();cp.n_ctx=4096;cp.n_batch=PROMPT_BATCH;cp.n_ubatch=128;cp.n_threads=threads;cp.n_threads_batch=threads;cp.abort_callback=abort_eval;cp.abort_callback_data=&s;
        s.ctx=llama_init_from_model(s.model,cp);if(!s.ctx||s.cancelled)throw std::runtime_error("Cannot create model context");
    }catch(const std::exception &x){if(h)reinterpret_cast<Engine*>(h)->clear();fail(e,x.what());}
}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_configureThreads(JNIEnv *e,jclass,jlong h,jint generation,jint prompt){
    try{
        auto &s=engine(h);if(!s.ctx)throw std::runtime_error("Model context unavailable");
        if(generation<1||generation>6||prompt<1||prompt>6)throw std::runtime_error("Invalid inference thread profile");
        llama_set_n_threads(s.ctx,generation,prompt);
        if(llama_n_threads(s.ctx)!=generation||llama_n_threads_batch(s.ctx)!=prompt)throw std::runtime_error("Could not apply CPU thread profile");
    }catch(const std::exception &x){fail(e,x.what());}
}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_LocalBunker_answer(JNIEnv *e,jobject self,jlong h,jbyteArray jsys,jbyteArray juser,jint maxTokens){
    try{
        const int limit=std::max(64,std::min(384,static_cast<int>(maxTokens)));
        auto &s=engine(h);if(!s.model||!s.ctx)throw std::runtime_error("Model not loaded");
        PromptAttempt attempt{s};
        auto sys=bytes(e,jsys),user=bytes(e,juser);
        const char *tmpl=llama_model_chat_template(s.model,nullptr);
        if(!tmpl)throw std::runtime_error("Choose an instruction model with a chat template");
        llama_chat_message msgs[]={{"system",sys.c_str()},{"user",user.c_str()}};
        std::vector<char> formatted(sys.size()+user.size()+4096);
        int n=llama_chat_apply_template(tmpl,msgs,2,true,formatted.data(),formatted.size());
        if(n<0)throw std::runtime_error("Unsupported chat template");
        if(static_cast<size_t>(n)>=formatted.size()){formatted.resize(n+1);n=llama_chat_apply_template(tmpl,msgs,2,true,formatted.data(),formatted.size());}
        if(n<=0||static_cast<size_t>(n)>=formatted.size())throw std::runtime_error("Cannot format prompt");
        auto vocab=llama_model_get_vocab(s.model);
        int count=llama_tokenize(vocab,formatted.data(),n,nullptr,0,true,true);
        if(count>=0||-count>static_cast<int>(llama_n_ctx(s.ctx))-limit)throw std::runtime_error("Question and reference context exceed model capacity; try a shorter question");
        std::vector<llama_token> tokens(-count);
        count=llama_tokenize(vocab,formatted.data(),n,tokens.data(),tokens.size(),true,true);
        if(count<=0)throw std::runtime_error("Cannot tokenize prompt");
        tokens.resize(count);
        // Restrict partial reuse to ordinary full-attention decoder models.
        // Incompatible architectures and failed trims fall back to full prefill.
        const bool cacheEligible=llama_model_n_swa(s.model)==0&&!llama_model_is_recurrent(s.model)&&!llama_model_is_hybrid(s.model)&&!llama_model_is_diffusion(s.model);
        PromptMemory memory{llama_get_memory(s.ctx)};
        const size_t reused=lastlight::prepare_prompt_cache(s.cachedPrompt,tokens,memory,cacheEligible);
        jclass cls=e->GetObjectClass(self);
        jmethodID report=e->GetMethodID(cls,"promptProgress","(II)V"),decode=e->GetMethodID(cls,"decoding","()V");
        if(!report||!decode)return;
        e->CallVoidMethod(self,report,static_cast<jint>(reused),count);if(e->ExceptionCheck())return;
        for(size_t pos=reused;pos<tokens.size()&&!s.cancelled;pos+=PROMPT_BATCH){
            int batch=static_cast<int>(std::min<size_t>(PROMPT_BATCH,tokens.size()-pos));
            if(llama_decode(s.ctx,llama_batch_get_one(tokens.data()+pos,batch))!=0){if(s.cancelled)return;throw std::runtime_error("Model could not process prompt");}
            e->CallVoidMethod(self,report,static_cast<jint>(pos+batch),count);if(e->ExceptionCheck())return;
        }
        if(s.cancelled)return;
        e->CallVoidMethod(self,decode);if(e->ExceptionCheck())return;
        std::unique_ptr<llama_sampler,decltype(&llama_sampler_free)> sampler(llama_sampler_init_greedy(),llama_sampler_free);
        if(!sampler)throw std::runtime_error("Cannot initialize sampler");
        jmethodID append=e->GetMethodID(e->GetObjectClass(self),"appendPiece","([B)V");if(!append)return;
        jmethodID capped=e->GetMethodID(cls,"reachedLengthLimit","()V");if(!capped)return;
        jmethodID generated=e->GetMethodID(cls,"reportGeneratedTokens","(I)V");if(!generated)return;
        int generatedCount=0;
        std::vector<char> piece(256);
        for(int i=0;i<limit&&!s.cancelled;i++){
            llama_token t=llama_sampler_sample(sampler.get(),s.ctx,-1);if(llama_vocab_is_eog(vocab,t))break;
            ++generatedCount;
            int len=llama_token_to_piece(vocab,t,piece.data(),piece.size(),0,false);
            if(len<0){piece.resize(-len);len=llama_token_to_piece(vocab,t,piece.data(),piece.size(),0,false);}
            if(len>0){jbyteArray a=e->NewByteArray(len);if(!a)return;e->SetByteArrayRegion(a,0,len,reinterpret_cast<const jbyte*>(piece.data()));e->CallVoidMethod(self,append,a);e->DeleteLocalRef(a);if(e->ExceptionCheck())return;}
            if(i==limit-1&&!s.cancelled){e->CallVoidMethod(self,capped);if(e->ExceptionCheck())return;}
            if(i<limit-1&&llama_decode(s.ctx,llama_batch_get_one(&t,1))!=0){if(s.cancelled)return;throw std::runtime_error("Model generation stopped unexpectedly");}
        }
        if(!s.cancelled){e->CallVoidMethod(self,generated,static_cast<jint>(generatedCount));if(e->ExceptionCheck())return;}
        if(cacheEligible&&!s.cancelled){s.cachedPrompt=std::move(tokens);attempt.keep=true;}
    }catch(const std::exception &x){fail(e,x.what());}
}
