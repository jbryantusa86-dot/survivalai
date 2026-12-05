package com.lastlight.fieldreference;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.os.Build;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** One serialized on-device model context, no networking or file copying. */
public final class LocalBunker {
    private static final boolean AVAILABLE;
    static {boolean ok=false;try{System.loadLibrary("lastlight_llama");ok=true;}catch(UnsatisfiedLinkError ignored){}AVAILABLE=ok;}
    private static native long createEngine();
    private static native void freeEngine(long h);
    private static native void prepare(long h);
    private static native void stop(long h);
    private static native void resetPromptCache(long h);
    private static native void loadModel(long h,int fd,int threads)throws IOException;
    private static native void configureThreads(long h,int generation,int prompt)throws IOException;
    private native void answer(long h,byte[] system,byte[] user,int maxTokens)throws IOException;
    private final Context context;
    private final SharedPreferences prefs;
    private volatile Runnable wakeChanged;
    private boolean keepAwakePreference=true,activeKeepAwake=true;
    @JavascriptInterface public synchronized boolean setKeepScreenAwake(boolean enabled){
        if(closed||busy())return false;
        keepAwakePreference=enabled;return true;
    }
    synchronized boolean keepScreenAwake(){return InferenceProfile.keepScreenAwake(activeKeepAwake,phase,stopped,closed);}
    private void notifyWakeState(){Runnable r=wakeChanged;if(r!=null)r.run();}
    private final ExecutorService serial=Executors.newSingleThreadExecutor();
    private final ByteArrayOutputStream output=new ByteArrayOutputStream();
    private long handle;
    private volatile String loaded="";
    private String phase="idle",error="";
    private boolean closed=false,stopped=false,lengthLimited=false;
    private synchronized void reachedLengthLimit(){if(!closed&&!stopped)lengthLimited=true;}
    private int promptDone=0,promptTotal=0,promptCached=0,generatedTokens=0;
    private synchronized void reportGeneratedTokens(int count){if(!closed&&!stopped)generatedTokens=count;}
    private long started=0,processingStarted=0,generationStarted=0,finished=0;
    private boolean warmStart=false;
    private String performanceProfile="balanced",activeProfile="balanced";
    private int generationThreads=0,promptThreads=0;
    private int thermalStart=-1,thermalEnd=-1,thermalPeak=-1;
    private long thermalSampleAt=-1000;
    private int readThermal(){
        if(Build.VERSION.SDK_INT<29)return -1;
        try{PowerManager pm=(PowerManager)context.getSystemService(Context.POWER_SERVICE);return pm==null?-1:pm.getCurrentThermalStatus();}
        catch(RuntimeException e){return -1;}
    }
    private void sampleThermal(boolean force){
        long now=android.os.SystemClock.elapsedRealtime();
        if(!force&&now-thermalSampleAt<1000)return;
        thermalSampleAt=now;int value=readThermal();
        if(value>=0&&value<=6){thermalEnd=value;thermalPeak=Math.max(thermalPeak,value);}
    }
    @JavascriptInterface public synchronized boolean setPerformanceProfile(String mode){
        if(closed||busy()||!InferenceProfile.valid(mode))return false;
        performanceProfile=mode;return true;
    }
    private synchronized void promptProgress(int done,int total){if(!closed&&!stopped){phase="processing";if(promptTotal==0)promptCached=done;promptDone=done;promptTotal=total;}}
    private synchronized void decoding(){if(!closed&&!stopped){generationStarted=android.os.SystemClock.elapsedRealtime();phase="generating";}}
    LocalBunker(Context c,Runnable onWakeChanged){context=c.getApplicationContext();prefs=context.getSharedPreferences("bunker-model-v1",Context.MODE_PRIVATE);wakeChanged=onWakeChanged;}
    synchronized boolean busy(){return InferenceProfile.isActivePhase(phase)||"releasing".equals(phase);}
    @JavascriptInterface public synchronized String memoryStatus(){
        try{ActivityManager am=(ActivityManager)context.getSystemService(Context.ACTIVITY_SERVICE);if(am==null)return "{}";
            ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();am.getMemoryInfo(info);
            return new JSONObject().put("availableMiB",info.availMem/(1024*1024)).put("totalMiB",info.totalMem/(1024*1024)).put("lowMemory",info.lowMemory).put("loaded",!loaded.isEmpty()).toString();
        }catch(Exception e){return "{}";}
    }
    // Release only our own native engine. Serialize with pending cache/answer work.
    @JavascriptInterface public synchronized boolean releaseModel(){
        if(closed||busy())return false;
        final long h=handle;if(h==0)return true;
        handle=0;loaded="";phase="releasing";error="";
        serial.execute(()->{try{freeEngine(h);}finally{synchronized(this){if(!closed)phase="idle";}notifyWakeState();}});
        return true;
    }
    synchronized void select(Uri u)throws IOException{
        if(closed||busy())throw new IOException("Stop the current answer first");
        if(u==null||!"content".equals(u.getScheme()))throw new IOException("Choose a local GGUF model");
        String name="";
        try(Cursor c=context.getContentResolver().query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}
        if(name==null||!name.toLowerCase(java.util.Locale.ROOT).endsWith(".gguf"))throw new IOException("Choose a .gguf instruction model");
        try(ParcelFileDescriptor fd=context.getContentResolver().openFileDescriptor(u,"r")){
            if(fd==null||fd.getStatSize()<=0||fd.getStatSize()>3L*1024*1024*1024)throw new IOException("Select a local GGUF model no larger than 3 GiB");
        }
        context.getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(!prefs.edit().putString("uri",u.toString()).putString("name",name).commit())throw new IOException("Could not save model link");
        clearPromptCache();phase="idle";error="";output.reset();
    }
    @JavascriptInterface public synchronized String status(){
        try{if(busy())sampleThermal(false);long now=finished>0?finished:android.os.SystemClock.elapsedRealtime();return new JSONObject().put("thermalStart",thermalStart).put("thermalEnd",thermalEnd).put("thermalPeak",thermalPeak).put("warmStart",warmStart).put("performanceProfile",activeProfile).put("generationThreads",generationThreads).put("promptThreads",promptThreads).put("loadMs",processingStarted>0?processingStarted-started:-1).put("promptMs",generationStarted>0?generationStarted-processingStarted:-1).put("generationMs",generationStarted>0?Math.max(0,now-generationStarted):-1).put("available",AVAILABLE).put("model",prefs.getString("name","")).put("state",phase).put("lengthLimited",lengthLimited).put("promptDone",promptDone).put("promptTotal",promptTotal).put("promptCached",promptCached).put("generatedTokens",generatedTokens).put("elapsed",started==0?0:(android.os.SystemClock.elapsedRealtime()-started)/1000).put("error",error).put("text",new String(output.toByteArray(),StandardCharsets.UTF_8)).toString();}
        catch(Exception e){return "{}";}
    }
    @JavascriptInterface public synchronized boolean start(String system,String question,int maxTokens){
        final int limit=Math.max(64,Math.min(384,maxTokens));
        if(closed||busy()||!AVAILABLE||system==null||question==null||system.length()>22000||question.length()>6000)return false;
        final String uri=prefs.getString("uri","");
        if(uri.isEmpty())return false;
        try{if(handle==0)handle=createEngine();if(handle==0)throw new IOException("Cannot initialize model runtime");prepare(handle);}
        catch(Exception e){phase="error";error="Cannot initialize model runtime";return false;}
        final InferenceProfile profile=InferenceProfile.choose(performanceProfile,Runtime.getRuntime().availableProcessors());
        activeProfile=performanceProfile;activeKeepAwake=keepAwakePreference;generationThreads=profile.generationThreads;promptThreads=profile.promptThreads;
        final long h=handle;stopped=false;lengthLimited=false;output.reset();error="";phase="loading";promptDone=promptTotal=promptCached=generatedTokens=0;started=android.os.SystemClock.elapsedRealtime();processingStarted=generationStarted=finished=0;warmStart=uri.equals(loaded);
        thermalStart=thermalEnd=thermalPeak=-1;sampleThermal(true);thermalStart=thermalEnd;
        notifyWakeState();
        serial.execute(()->{
            try{
                if(!uri.equals(loaded)){
                    loaded="";
                    try(ParcelFileDescriptor fd=context.getContentResolver().openFileDescriptor(Uri.parse(uri),"r")){
                        if(fd==null||fd.getStatSize()<=0||fd.getStatSize()>3L*1024*1024*1024)throw new IOException("Model file unavailable; choose it again");
                        ActivityManager am=(ActivityManager)context.getSystemService(Context.ACTIVITY_SERVICE);
                        ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
                        if(am!=null){am.getMemoryInfo(info);long required=fd.getStatSize()+512L*1024*1024;if(info.lowMemory||info.availMem<required)throw new IOException("Not enough available RAM to load model ("+info.availMem/(1024*1024)+" MiB available; "+required/(1024*1024)+" MiB safety estimate). Close memory-heavy apps or choose a smaller model and retry");}
                        loadModel(h,fd.getFd(),profile.generationThreads);
                        loaded=uri;
                    }
                }
                synchronized(this){if(stopped||closed){phase="stopped";finished=android.os.SystemClock.elapsedRealtime();return;}processingStarted=android.os.SystemClock.elapsedRealtime();phase="processing";}
                configureThreads(h,profile.generationThreads,profile.promptThreads);
                answer(h,system.getBytes(StandardCharsets.UTF_8),question.getBytes(StandardCharsets.UTF_8),limit);
                synchronized(this){finished=android.os.SystemClock.elapsedRealtime();sampleThermal(true);phase=stopped?"stopped":"ready";}
            }catch(Exception e){synchronized(this){finished=android.os.SystemClock.elapsedRealtime();sampleThermal(true);phase=stopped?"stopped":"error";error=stopped?"":String.valueOf(e.getMessage());}}
            finally{
                synchronized(this){if(InferenceProfile.isActivePhase(phase)){finished=android.os.SystemClock.elapsedRealtime();phase=stopped?"stopped":"error";error=stopped?"":"Inference ended unexpectedly";}}
                notifyWakeState();
            }
        });
        return true;
    }
    private synchronized void appendPiece(byte[] bytes){if(!closed&&!stopped&&output.size()+bytes.length<=131072)output.write(bytes,0,bytes.length);}
    // Serialize cache invalidation with native inference and model switching.
    @JavascriptInterface public synchronized void clearPromptCache(){if(closed)return;final long h=handle;if(h!=0)serial.execute(()->resetPromptCache(h));}
    @JavascriptInterface public synchronized void cancel(){if(busy()){stopped=true;notifyWakeState();if(handle!=0)stop(handle);}}
    synchronized void close(){if(closed)return;cancel();closed=true;notifyWakeState();wakeChanged=null;final long h=handle;serial.execute(()->{if(h!=0)freeEngine(h);});serial.shutdown();}
}
