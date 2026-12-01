package com.lastlight.fieldreference;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
 private static final String HOST = "last-light.reference.local";
 private static final String HOME = "https://" + HOST + "/index.html";
 private static final int PICK = 21;
 private WebView web;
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
 private WebResourceResponse asset(WebResourceRequest request) {
  Uri u=request.getUrl();
  if(!isLocal(u))return error(403,"External access disabled");
  if(!"GET".equals(request.getMethod()))return error(405,"Method not allowed");
  String p=u.getPath();
  if(p==null||!p.startsWith("/")||p.contains("\\")||p.indexOf(0)>=0)return error(400,"Invalid path");
  for(String part:p.split("/"))if(part.equals("..")||part.equals("."))return error(400,"Invalid path");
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
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return asset(req);}
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    if(isLocal(req.getUrl()))return false;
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
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(picker!=null){picker.onReceiveValue(null);picker=null;}if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
