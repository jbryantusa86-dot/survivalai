package com.lastlight.fieldreference;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.database.Cursor;
import android.provider.OpenableColumns;
import org.json.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
 private static final String HOST = "last-light.reference.local";
 private static final String HOME = "https://" + HOST + "/index.html";
 private static final int PICK = 21, PICK_RESOURCES = 22;
 private WebView web;
 private boolean readerFullscreen=false;
 private void readerFullscreen(boolean on){readerFullscreen=on;getWindow().getDecorView().setSystemUiVisibility(on?(android.view.View.SYSTEM_UI_FLAG_FULLSCREEN|android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY):0);}

 private ValueCallback<Uri[]> picker;

 private boolean isLocal(Uri u) {
  return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())
     && (u.getPort() == -1 || u.getPort() == 443) && u.getUserInfo() == null;
 }
 private WebResourceResponse error(int code, String reason) {
  return new WebResourceResponse("text/plain","UTF-8",code,reason,Collections.emptyMap(),
    new ByteArrayInputStream(reason.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
 }
 private String mime(String p) {
  if(p.endsWith(".html"))return "text/html";
  if(p.endsWith(".js")||p.endsWith(".mjs"))return "application/javascript";
  if(p.endsWith(".css"))return "text/css";
  if(p.endsWith(".json"))return "application/json";
  if(p.endsWith(".svg"))return "image/svg+xml";
  if(p.endsWith(".png"))return "image/png";
  if(p.endsWith(".jpg")||p.endsWith(".jpeg"))return "image/jpeg";
  if(p.endsWith(".webp"))return "image/webp";
  if(p.endsWith(".woff2"))return "font/woff2";
  if(p.endsWith(".mp4"))return "video/mp4";
  if(p.endsWith(".wasm"))return "application/wasm";
  if(p.endsWith(".pdf"))return "application/pdf";
  String m=URLConnectionGuess(p);
  return m==null?"application/octet-stream":m;
 }
 private String URLConnectionGuess(String p) {return java.net.URLConnection.guessContentTypeFromName(p);}
 private android.content.SharedPreferences resources() {
  return getSharedPreferences("linked-pdfs",MODE_PRIVATE);
 }
 private JSONObject record(String id) {
  try{return new JSONObject(resources().getString(id,""));}catch(Exception e){return null;}
 }
 private boolean validId(String id){return id!=null&&id.matches("[a-f0-9-]{36}");}
 private WebResourceResponse json(JSONArray data) {
  return new WebResourceResponse("application/json","UTF-8",200,"OK",
    Collections.singletonMap("Cache-Control","no-store"),
    new ByteArrayInputStream(data.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
 }
 private WebResourceResponse listResources(){
  JSONArray arr=new JSONArray();
  for(String id:resources().getAll().keySet()){
   JSONObject r=record(id);if(r==null||!validId(id))continue;
   try{JSONObject out=new JSONObject();out.put("id",id);out.put("name",r.getString("name"));out.put("size",r.optLong("size",-1));arr.put(out);}catch(JSONException ignored){}
  }
  return json(arr);
 }
 private void pickResources(boolean multiple){
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);
  i.setType("application/pdf");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
  i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
  try{startActivityForResult(i,PICK_RESOURCES);}catch(Exception e){notifyResources("File picker unavailable");}
 }
 private void notifyResources(String message){
  web.evaluateJavascript("window.dispatchEvent(new CustomEvent('ll-native-resources',{detail:"+JSONObject.quote(message)+"}));",null);
 }
 private String addResource(Uri uri){
  if(uri==null||!"content".equals(uri.getScheme()))return null;
  try{
   for(String id:resources().getAll().keySet()){
    JSONObject r=record(id);if(r!=null&&uri.toString().equals(r.optString("uri"))){
     // Re-selecting the same document refreshes the permission.
     getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);return id;
    }
   }
   String name="Document.pdf";long size=-1;
   try(Cursor cursor=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)){
    if(cursor!=null&&cursor.moveToFirst()){if(!cursor.isNull(0))name=cursor.getString(0);if(!cursor.isNull(1))size=cursor.getLong(1);}
   }
   if(!name.toLowerCase(Locale.ROOT).endsWith(".pdf")&&!"application/pdf".equals(getContentResolver().getType(uri)))return null;
   getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
   JSONObject data=new JSONObject();data.put("uri",uri.toString());data.put("name",name);data.put("size",size);
   String id=UUID.randomUUID().toString();return resources().edit().putString(id,data.toString()).commit()?id:null;
  }catch(Exception e){return null;}
 }
 private void unlinkResource(String id){
  if(!validId(id))return;JSONObject r=record(id);if(r==null)return;
  if(resources().edit().remove(id).commit()){
   try{getContentResolver().releasePersistableUriPermission(Uri.parse(r.getString("uri")),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
  }
  notifyResources("Resource removed from library. Original file unchanged.");
 }
 // Narrow, read-only bridge: only original PDFs explicitly selected by the user.
 // No arbitrary filesystem paths, network requests, writes or deletion.
 public final class NativePdf {
  @JavascriptInterface public String describe(String id){
   JSONObject result=new JSONObject();
   try{
    if(!validId(id))throw new IOException("Invalid library ID");
    JSONObject r=record(id);if(r==null)throw new IOException("Resource missing; choose the PDF again");
    try(ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(Uri.parse(r.getString("uri")),"r")){
     if(fd==null)throw new IOException("Original file unavailable");
     long length=fd.getStatSize();if(length<0)length=r.optLong("size",-1);
     if(length<=0)throw new IOException("File size unavailable; choose a local downloaded PDF");
     result.put("name",r.optString("name","Document.pdf"));result.put("size",length);
    }
   }catch(Exception e){try{result.put("error",e.getMessage()==null?"Cannot access original PDF":e.getMessage());}catch(JSONException ignored){}}
   return result.toString();
  }
  @JavascriptInterface public String readChunk(String id,double offset,int count){
   if(!validId(id)||offset<0||!Double.isFinite(offset)||offset!=Math.floor(offset)||offset>9007199254740991d||count<1||count>524288)return "!Invalid PDF read request";
   JSONObject r=record(id);if(r==null)return "!Resource missing; choose the PDF again";
   try{
    Uri uri=Uri.parse(r.getString("uri"));long start=(long)offset;
    ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(uri,"r");
    if(fd==null)return "!Original file unavailable";
    try(ParcelFileDescriptor.AutoCloseInputStream in=new ParcelFileDescriptor.AutoCloseInputStream(fd)){
     long size=fd.getStatSize();if(size<0)size=r.optLong("size",-1);
     if(size<=0||start>=size||count>size-start)return "!Invalid file size or range";
     try{in.getChannel().position(start);}
     catch(IOException nonSeekable){
      long remaining=start;while(remaining>0){long skipped=in.skip(remaining);if(skipped<=0){if(in.read()<0)throw new EOFException("File ended early");skipped=1;}remaining-=skipped;}
     }
     byte[] bytes=new byte[count];int pos=0;while(pos<count){int n=in.read(bytes,pos,count-pos);if(n<0)throw new EOFException("File ended early");if(n==0)continue;pos+=n;}
     return android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP);
    }
   }catch(Exception e){return "!"+(e.getMessage()==null?"Cannot read original PDF":e.getMessage());}
  }
 }
 private WebResourceResponse resourceFile(WebResourceRequest request,String id){
  if(!validId(id))return error(404,"Resource not found");
  JSONObject r=record(id);if(r==null)return error(404,"Resource not found");
  ParcelFileDescriptor descriptor=null;
  ParcelFileDescriptor.AutoCloseInputStream in=null;
  try{
   descriptor=getContentResolver().openFileDescriptor(Uri.parse(r.getString("uri")),"r");
   if(descriptor==null)return error(404,"File unavailable");
   long size=descriptor.getStatSize();if(size<0)size=r.optLong("size",-1);
   in=new ParcelFileDescriptor.AutoCloseInputStream(descriptor);descriptor=null;
   String range=null;for(Map.Entry<String,String> entry:request.getRequestHeaders().entrySet())if("Range".equalsIgnoreCase(entry.getKey()))range=entry.getValue();
   Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
   if(size>=0)headers.put("Content-Length",Long.toString(size));
   boolean seekable=false;if(size>0){try{in.getChannel().position(0);seekable=true;}catch(IOException ignored){}}
   if(seekable)headers.put("Accept-Ranges","bytes");
   if(range!=null&&seekable){
    java.util.regex.Matcher matcher=java.util.regex.Pattern.compile("bytes=([0-9]+)-([0-9]*)").matcher(range);
    if(!matcher.matches()){in.close();return error(416,"Range not supported");}
    long start=Long.parseLong(matcher.group(1)),end=matcher.group(2).isEmpty()?size-1:Math.min(size-1,Long.parseLong(matcher.group(2)));
    if(start>=size||end<start){in.close();return error(416,"Range not satisfiable");}
    in.getChannel().position(start);long count=end-start+1;
    headers.put("Content-Range","bytes "+start+"-"+end+"/"+size);headers.put("Content-Length",Long.toString(count));
    final InputStream raw=in;
    InputStream bounded=new FilterInputStream(raw){
     long remaining=count;
     @Override public int read()throws IOException{if(remaining==0)return -1;int b=super.read();if(b>=0)remaining--;return b;}
     @Override public int read(byte[] b,int off,int len)throws IOException{if(len==0)return 0;if(remaining==0)return -1;int n=super.read(b,off,(int)Math.min(remaining,len));if(n>0)remaining-=n;return n;}
    };
    return new WebResourceResponse("application/pdf",null,206,"Partial Content",headers,bounded);
   }
   return new WebResourceResponse("application/pdf",null,200,"OK",headers,in);
  }catch(Exception e){try{if(in!=null)in.close();else if(descriptor!=null)descriptor.close();}catch(IOException ignored){}return error(404,"Original file unavailable; choose it again");}
 }
 private WebResourceResponse asset(WebResourceRequest request) {
  Uri u=request.getUrl();
  if(!isLocal(u))return error(403,"External access disabled");
  if(!"GET".equals(request.getMethod()))return error(405,"Method not allowed");
  String p=u.getPath();
  if(p==null||!p.startsWith("/")||p.contains("\\")||p.indexOf(0)>=0)return error(400,"Invalid path");
  for(String part:p.split("/"))if(part.equals("..")||part.equals("."))return error(400,"Invalid path");
  if(p.equals("/native/resources.json"))return listResources();
  if(p.startsWith("/native/pdf/"))return resourceFile(request,p.substring("/native/pdf/".length()));
  p=p.substring(1);
  if(p.isEmpty()||p.endsWith("/"))p+="index.html";
  try {
   InputStream stream=getAssets().open("site/"+p);
   String type=mime(p);
   Map<String,String> headers=new HashMap<>();
   headers.put("X-Content-Type-Options","nosniff");
   // Static assets only; no native JavaScript interface and no network permission.
   return new WebResourceResponse(type,type.startsWith("text/")||type.contains("javascript")||type.equals("application/json")?"UTF-8":null,200,"OK",headers,stream);
  } catch(IOException e) {return error(404,"Not bundled in this preview");}
 }
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  web=new WebView(this);setContentView(web);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(true);
  s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);
  s.setMediaPlaybackRequiresUserGesture(true);
  web.addJavascriptInterface(new NativePdf(),"LastLightPdf");
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return asset(req);}
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    if(isLocal(req.getUrl())){
     String path=req.getUrl().getPath();
     if(req.isForMainFrame()&&"/native/reader-fullscreen/on".equals(path)){readerFullscreen(true);return true;}
     if(req.isForMainFrame()&&"/native/reader-fullscreen/off".equals(path)){readerFullscreen(false);return true;}
     if(req.isForMainFrame()&&readerFullscreen)readerFullscreen(false);
     if(req.isForMainFrame()&&"/native/kiwix-library".equals(path)){startActivity(new Intent(MainActivity.this,KiwixActivity.class));return true;}
     if(req.isForMainFrame()&&"/native/add-pdfs".equals(path)){pickResources(false);return true;}
     if(req.isForMainFrame()&&path!=null&&path.startsWith("/native/unlink/")){unlinkResource(path.substring("/native/unlink/".length()));return true;}
     return false;
    }
    if(req.isForMainFrame())Toast.makeText(MainActivity.this,"External links are disabled in the offline preview",Toast.LENGTH_SHORT).show();
    return true;
   }
  });
  if(android.os.Build.VERSION.SDK_INT>=24){
   ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient(){
    @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req){return asset(req);}
   });
  }
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(picker!=null)picker.onReceiveValue(null);picker=cb;
    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    // Support PDF reader and existing local JSON import without broad storage permission.
    String[] types=params.getAcceptTypes();String type="*/*";
    if(types!=null&&types.length==1&&types[0]!=null&&types[0].contains("/")&&!types[0].contains(","))type=types[0];
    intent.setType(type);
    if(params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE)intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    try{startActivityForResult(intent,PICK);}catch(Exception e){picker=null;cb.onReceiveValue(null);}
    return true;
   }
  });
  if(state==null||web.restoreState(state)==null)web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==PICK_RESOURCES){
   if(result==RESULT_OK&&data!=null){
    Uri uri=data.getData();if(uri==null&&data.getClipData()!=null&&data.getClipData().getItemCount()>0)uri=data.getClipData().getItemAt(0).getUri();
    String id=addResource(uri);
    if(id!=null){
     JSONObject r=record(id);
     web.evaluateJavascript("window.dispatchEvent(new CustomEvent('ll-native-selected',{detail:{id:"+JSONObject.quote(id)+",name:"+JSONObject.quote(r.optString("name","Document.pdf"))+"}}));",null);
    }else notifyResources("Could not link this PDF. Select a local PDF again.");
   }else notifyResources("No files selected.");
   return;
  }
  if(request==PICK&&picker!=null){
   ValueCallback<Uri[]> cb=picker;picker=null;
   Uri[] out=WebChromeClient.FileChooserParams.parseResult(result,data);
   if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){
    android.content.ClipData clip=data.getClipData();out=new Uri[clip.getItemCount()];
    for(int i=0;i<out.length;i++)out[i]=clip.getItemAt(i).getUri();
   }
   cb.onReceiveValue(out);
  }
 }
 @Override protected void onSaveInstanceState(Bundle state){if(web!=null)web.saveState(state);super.onSaveInstanceState(state);}
 @Override public void onBackPressed(){if(readerFullscreen){readerFullscreen(false);if(web!=null)web.evaluateJavascript("document.getElementById('exit-full')?.click()",null);return;}if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(picker!=null){picker.onReceiveValue(null);picker=null;}if(web!=null){web.removeJavascriptInterface("LastLightPdf");web.destroy();web=null;}super.onDestroy();}
}
