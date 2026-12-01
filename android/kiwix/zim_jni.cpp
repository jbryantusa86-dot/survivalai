// Last Light native archive adapter. Uses public libzim 9.8.2 APIs.
#include <jni.h>
#include <zim/archive.h>
#include <zim/item.h>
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
        // libzim's documented fd constructor does not take ownership of the caller's fd.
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
