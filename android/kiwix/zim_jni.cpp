// Last Light native archive adapter. Uses public libzim 9.8.2 APIs.
#include <jni.h>
#include <zim/archive.h>
#include <zim/item.h>
#include <zim/entry.h>
#include <zim/search.h>
#include <zim/suggestion.h>
#include <algorithm>
#include <cctype>
#include <unordered_set>
#include <vector>
#include <cstdint>
#include <memory>
#include <stdexcept>
#include <string>

namespace {
zim::Archive& archive(jlong h) {
    if (!h) throw std::runtime_error("Archive is not open");
    return *reinterpret_cast<zim::Archive*>(h);
}
void fail(JNIEnv* env,const std::exception& e) {
    env->ThrowNew(env->FindClass("java/io/IOException"),e.what());
}
jbyteArray bytes(JNIEnv* e,const char* data,size_t n) {
    if (n>32u*1024u*1024u) throw std::runtime_error("Entry exceeds 32 MiB preview limit");
    auto out=e->NewByteArray(static_cast<jsize>(n));
    if(out && n) e->SetByteArrayRegion(out,0,static_cast<jsize>(n),reinterpret_cast<const jbyte*>(data));
    return out;
}
jbyteArray bytes(JNIEnv* e,const std::string& s) { return bytes(e,s.data(),s.size()); }
std::string path(JNIEnv* e,jbyteArray a) {
    if(!a||e->GetArrayLength(a)>16384) throw std::runtime_error("Invalid archive path");
    std::string s(e->GetArrayLength(a),'\0');
    if(!s.empty())e->GetByteArrayRegion(a,0,s.size(),reinterpret_cast<jbyte*>(s.data()));
    if(s.empty()||s.find('\0')!=std::string::npos)throw std::runtime_error("Invalid archive path");
    return s;
}
}
extern "C" JNIEXPORT jlong JNICALL Java_com_lastlight_fieldreference_ZimArchive_open(JNIEnv* env,jclass,jint fd,jlong offset,jlong length){
    try{
        if(fd<0||offset<0||length<=0)throw std::runtime_error("Choose a locally stored, seekable ZIM file");
        // Patched libzim owns a CLOEXEC duplicate; the caller closes the original fd.
        return reinterpret_cast<jlong>(new zim::Archive(fd,offset,length));
    }catch(const std::exception& e){fail(env,e);return 0;}
}
extern "C" JNIEXPORT void JNICALL Java_com_lastlight_fieldreference_ZimArchive_close(JNIEnv*,jclass,jlong h){
    delete reinterpret_cast<zim::Archive*>(h);
}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_main(JNIEnv* env,jclass,jlong h){
    try{return bytes(env,archive(h).getMainEntry().getItem(true).getPath());}
    catch(const std::exception& e){fail(env,e);return nullptr;}
}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_canonical(JNIEnv* env,jclass,jlong h,jbyteArray p){
    try{return bytes(env,archive(h).getEntryByPath(path(env,p)).getItem(true).getPath());}
    catch(const std::exception& e){fail(env,e);return nullptr;}
}
extern "C" JNIEXPORT jobjectArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_read(JNIEnv* env,jclass,jlong h,jbyteArray p){
    try{
        auto item=archive(h).getEntryByPath(path(env,p)).getItem(true);
        if(item.getSize()>32u*1024u*1024u)throw std::runtime_error("Entry exceeds 32 MiB preview limit");
        auto data=item.getData();
        auto out=env->NewObjectArray(2,env->FindClass("[B"),nullptr);
        if(!out)return nullptr;
        auto mime=bytes(env,item.getMimetype());
        auto body=bytes(env,data.data(),data.size());
        if(!mime||!body)return nullptr;
        env->SetObjectArrayElement(out,0,mime);
        env->SetObjectArrayElement(out,1,body);
        return out;
    }catch(const std::exception& e){fail(env,e);return nullptr;}
}

extern "C" JNIEXPORT jobjectArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_search(JNIEnv* env,jclass,jlong h,jbyteArray raw,jint limit){
    try {
        auto& a=archive(h);
        const auto query=path(env,raw);
        if(query.size()>640)throw std::runtime_error("Search query too long");
        const int count=std::clamp(static_cast<int>(limit),1,30);
        std::vector<std::string> rows(1,"Title search");
        std::unordered_set<std::string> seen;
        auto add=[&](const std::string& p,const std::string& title){
            if(!p.empty() && seen.size()<static_cast<size_t>(count) && seen.insert(p).second){
                rows.push_back(p); rows.push_back(title.empty()?p:title);
            }
        };
        // Exact article lookup works even when an archive's Xapian indexes are unusable.
        std::vector<std::string> variants{query};
        std::string capital=query;
        if(!capital.empty())capital[0]=static_cast<char>(std::toupper(static_cast<unsigned char>(capital[0])));
        if(capital!=query)variants.push_back(capital);
        for(auto candidate:variants){
            try{auto entry=a.getEntryByTitle(candidate);add(entry.getPath(),entry.getTitle());}catch(const std::exception&){}
            std::replace(candidate.begin(),candidate.end(),' ','_');
            for(const auto& prefix:std::vector<std::string>{"","A/"}){
                try{auto entry=a.getEntryByPath(prefix+candidate);add(entry.getPath(),entry.getTitle());}catch(const std::exception&){}
            }
        }
        bool usable=!seen.empty();
        if(usable)rows[0]="Exact article";
        if(seen.empty()&&a.hasFulltextIndex()){
            try{
                zim::Searcher searcher(a);
                auto result=searcher.search(zim::Query(query)).getResults(0,count);
                for(auto it=result.begin();it!=result.end();++it)add(it.getPath(),it.getTitle());
                rows[0]="Full-text search";usable=true;
            }catch(const std::exception&){rows[0]="Title search";rows.resize(1);seen.clear();}
        }
        if(seen.empty()){
            rows[0]="Title search";
            try{
                auto entry=a.getEntryByTitle(query);
                add(entry.getPath(),entry.getTitle());
            }catch(const std::exception&){}
            try{
                zim::SuggestionSearcher suggestions(a);
                auto result=suggestions.suggest(query).getResults(0,count);
                for(auto it=result.begin();it!=result.end();++it)add(it->getPath(),it->getTitle());
                usable=true;
            }catch(const std::exception&){
                if(seen.empty()&&!usable)rows[0]="Title index unavailable";
                else if(seen.empty())rows[0]="No matching articles";
            }
        }
        auto out=env->NewObjectArray(static_cast<jsize>(rows.size()),env->FindClass("[B"),nullptr);
        if(!out)return nullptr;
        for(size_t i=0;i<rows.size();++i){
            auto b=bytes(env,rows[i]);
            if(!b)return nullptr;
            env->SetObjectArrayElement(out,static_cast<jsize>(i),b);env->DeleteLocalRef(b);
        }
        return out;
    }catch(const std::exception& e){fail(env,e);return nullptr;}
}

extern "C" JNIEXPORT jbyteArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_title(JNIEnv* env,jclass,jlong h){
    try{
        auto title=archive(h).getMetadata("Title");
        if(title.size()>4096)return bytes(env,std::string());
        return bytes(env,title);
    }catch(const std::exception&){return bytes(env,std::string());}
}


// Enumerate small document archives, not encyclopedia-scale collections.
extern "C" JNIEXPORT jobjectArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_listPdfs(JNIEnv* env,jclass,jlong h){
    try{
        auto& a=archive(h);
        std::vector<std::string> rows(1,"Complete");
        if(a.getEntryCount()>20000){rows[0]="Large archive skipped";}else{
            std::unordered_set<std::string> seen;
            for(auto entry:a.iterByPath()){
                if(entry.isRedirect())continue;
                auto item=entry.getItem();
                if(item.getMimetype()!="application/pdf")continue;
                auto p=item.getPath();
                if(p.empty()||p.size()>4096||!seen.insert(p).second)continue;
                if(seen.size()>500){rows[0]="Document limit reached";break;}
                rows.push_back(p);rows.push_back(entry.getTitle());rows.push_back(std::to_string(item.getSize()));
            }
        }
        auto out=env->NewObjectArray(static_cast<jsize>(rows.size()),env->FindClass("[B"),nullptr);
        if(!out)return nullptr;
        for(size_t i=0;i<rows.size();i++){auto b=bytes(env,rows[i]);if(!b)return nullptr;env->SetObjectArrayElement(out,static_cast<jsize>(i),b);env->DeleteLocalRef(b);}
        return out;
    }catch(const std::exception& e){fail(env,e);return nullptr;}
}
extern "C" JNIEXPORT jlong JNICALL Java_com_lastlight_fieldreference_ZimArchive_pdfSize(JNIEnv* env,jclass,jlong h,jbyteArray p){
    try{
        auto item=archive(h).getEntryByPath(path(env,p)).getItem(true);
        if(item.getMimetype()!="application/pdf")throw std::runtime_error("Not a PDF entry");
        if(item.getSize()==0||item.getSize()>512ull*1024*1024)throw std::runtime_error("PDF exceeds supported size");
        return static_cast<jlong>(item.getSize());
    }catch(const std::exception& e){fail(env,e);return 0;}
}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_lastlight_fieldreference_ZimArchive_pdfRange(JNIEnv* env,jclass,jlong h,jbyteArray p,jlong offset,jint count){
    try{
        auto item=archive(h).getEntryByPath(path(env,p)).getItem(true);
        if(item.getMimetype()!="application/pdf"||item.getSize()>512ull*1024*1024||offset<0||count<1||count>524288||static_cast<uint64_t>(offset)>item.getSize()||static_cast<uint64_t>(count)>item.getSize()-static_cast<uint64_t>(offset))throw std::runtime_error("Invalid PDF entry range");
        auto data=item.getData(static_cast<zim::offset_type>(offset),static_cast<zim::size_type>(count));
        if(data.size()!=static_cast<size_t>(count))throw std::runtime_error("Incomplete PDF entry");
        return bytes(env,data.data(),data.size());
    }catch(const std::exception& e){fail(env,e);return nullptr;}
}
