package com.lastlight.fieldreference;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.provider.DocumentsContract;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
 private static final String HOST = "last-light.reference.local";
 private static final String HOME = "https://" + HOST + "/index.html";
 private static final int PICK = 21, PICK_RESOURCES = 22, PICK_PDF_FOLDER = 23, PICK_PDF_BATCH = 24, PICK_REFERENCE_FOLDER = 25, PICK_MAPS = 26, SAVE_WAYPOINTS = 28, PICK_MAP_FOLDER = 29;
 private final ExecutorService pdfImports=Executors.newSingleThreadExecutor();
 private volatile boolean pdfImportClosed=false;
 private boolean pdfImportBusy=false;
 private WebView web;
 private LocalBunker localBunker;
 private boolean inferenceResumed=false;
 // Always recompute on the UI thread so a queued notification cannot leave
 // a stale screen flag after completion, cancellation or navigation.
 private void refreshInferenceScreen(){runOnUiThread(()->{
  if(isDestroyed())return;
  final int flag=android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
  if(inferenceResumed&&localBunker!=null&&localBunker.keepScreenAwake())getWindow().addFlags(flag);
  else getWindow().clearFlags(flag);
 });}
 private static final int PICK_BUNKER_MODEL=30, SAVE_RECOVERY=31;
 private void pickBunkerModel(){if(localBunker==null||localBunker.busy()){Toast.makeText(this,"Stop the current answer first",Toast.LENGTH_SHORT).show();return;}Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);try{startActivityForResult(i,PICK_BUNKER_MODEL);}catch(Exception e){Toast.makeText(this,"Model picker unavailable",Toast.LENGTH_SHORT).show();}}
 private boolean readerFullscreen=false;
 private static final int GPS_PERMISSION=27;
 private byte[] waypointExport;
 private boolean waypointExportBusy=false;
 private static final int MAX_WAYPOINT_BACKUP=2*1024*1024;
 private void exportWaypoints(){
  if(!onMapPage()||waypointExportBusy)return;
  waypointExportBusy=true;
  web.evaluateJavascript("typeof window.llWaypointBackup==='function'?window.llWaypointBackup():null",result->{
   try{
    if(!onMapPage())throw new IOException("Map page closed");
    JSONObject backup=new JSONObject(result);
    if(!"last-light-waypoints".equals(backup.optString("format"))||backup.optInt("version")!=1||backup.getJSONArray("waypoints").length()>1000)throw new IOException("Invalid waypoint backup");
    byte[] bytes=backup.toString(2).getBytes(java.nio.charset.StandardCharsets.UTF_8);
    if(bytes.length>MAX_WAYPOINT_BACKUP)throw new IOException("Waypoint backup too large");
    waypointExport=bytes;
    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
    i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/json");
    i.putExtra(Intent.EXTRA_TITLE,"Last-Light-Waypoints-"+new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date())+".json");
    i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
    startActivityForResult(i,SAVE_WAYPOINTS);
   }catch(Exception e){waypointExport=null;waypointExportBusy=false;navStatus("ll-waypoint-export","Unable to start export. Open saved waypoints and try again.");}
  });
 }
 private void finishWaypointExport(int result,Intent data){
  final byte[] payload=waypointExport;waypointExport=null;
  if(result!=RESULT_OK||data==null||data.getData()==null){waypointExportBusy=false;navStatus("ll-waypoint-export","Export cancelled.");return;}
  if(payload==null){waypointExportBusy=false;navStatus("ll-waypoint-export","Export interrupted. Try again.");return;}
  final Uri uri=data.getData();
  pdfImports.execute(()->{
   String message="Waypoint backup saved.";
   try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
    if(out==null)throw new IOException("Cannot write backup");
    out.write(payload);out.flush();
   }catch(Exception e){message="Backup could not be written. Check your storage and export again.";}
   final String status=message;
   runOnUiThread(()->{waypointExportBusy=false;if(!pdfImportClosed)navStatus("ll-waypoint-export",status);});
  });
 }

 private byte[] recoveryExport;
 private boolean recoveryBusy=false;
 private static final int MAX_RECOVERY_BACKUP=1024*1024;
 private boolean onLibraryPage(){
  if(web==null)return false;
  Uri u=Uri.parse(web.getUrl()==null?"":web.getUrl());
  return isLocal(u)&&"/literature.html".equals(u.getPath());
 }
 private void exportRecovery(){
  if(!onLibraryPage()||recoveryBusy)return;
  recoveryBusy=true;
  web.evaluateJavascript("typeof window.llRecoveryBackup==='function'?window.llRecoveryBackup():null",value->{
   try{
    if(!onLibraryPage())throw new IOException("Library closed");
    JSONObject obj=new JSONObject(value);
    if(!"last-light-recovery".equals(obj.optString("format"))||obj.optInt("version")!=1||obj.optJSONObject("settings")==null||obj.optJSONObject("inventory")==null)throw new IOException("Invalid backup");
    byte[] bytes=obj.toString(2).getBytes(java.nio.charset.StandardCharsets.UTF_8);
    if(bytes.length>MAX_RECOVERY_BACKUP)throw new IOException("Backup exceeds 1 MB");
    recoveryExport=bytes;
    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
    i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/json");
    i.putExtra(Intent.EXTRA_TITLE,"Last-Light-Recovery-"+new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date())+".json");
    i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);startActivityForResult(i,SAVE_RECOVERY);
   }catch(Exception e){recoveryBusy=false;recoveryExport=null;navStatus("ll-recovery-export","Export could not start. Refresh inventory and try again.");}
  });
 }
 private void finishRecovery(int result,Intent data){
  byte[] payload=recoveryExport;recoveryExport=null;
  if(result!=RESULT_OK||data==null||data.getData()==null||payload==null){recoveryBusy=false;navStatus("ll-recovery-export",payload==null?"Export interrupted. Try again.":"Export cancelled.");return;}
  Uri uri=data.getData();
  pdfImports.execute(()->{
   String message="Recovery backup saved.";
   try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
    if(out==null)throw new IOException("Cannot write backup");
    out.write(payload);out.flush();
   }catch(Exception e){message="Backup write failed. Check storage and try again.";}
   final String status=message;
   runOnUiThread(()->{recoveryBusy=false;if(!pdfImportClosed)navStatus("ll-recovery-export",status);});
  });
 }

 private final android.os.Handler navHandler=new android.os.Handler(android.os.Looper.getMainLooper());
 private android.location.LocationManager gpsManager;
 private android.location.LocationListener gpsListener;
 private Runnable gpsTimeout;
 private android.hardware.SensorManager compassManager;
 private android.hardware.SensorEventListener compassListener;
 private boolean onMapPage(){
  if(web==null)return false;
  Uri u=Uri.parse(web.getUrl()==null?"":web.getUrl());return isLocal(u)&&"/maps.html".equals(u.getPath());
 }
 private void navEvent(String name,JSONObject detail){
  if(onMapPage())web.evaluateJavascript("window.dispatchEvent(new CustomEvent("+JSONObject.quote(name)+",{detail:"+detail.toString()+"}));",null);
 }
 private void navStatus(String name,String message){
  JSONObject j=new JSONObject();try{j.put("message",message);}catch(JSONException ignored){}navEvent(name,j);
 }
 private void stopGps(){
  if(gpsTimeout!=null){navHandler.removeCallbacks(gpsTimeout);gpsTimeout=null;}
  if(gpsManager!=null&&gpsListener!=null)try{gpsManager.removeUpdates(gpsListener);}catch(Exception ignored){}
  gpsListener=null;
 }
 private void startGps(){
  if(!onMapPage())return;
  stopGps();
  if(checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
   requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,android.Manifest.permission.ACCESS_COARSE_LOCATION},GPS_PERMISSION);return;
  }
  gpsManager=(android.location.LocationManager)getSystemService(LOCATION_SERVICE);
  if(gpsManager==null){navStatus("ll-gps","Satellite positioning is unavailable on this device.");return;}
  try{
   if(!gpsManager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)){navStatus("ll-gps","Enable Location in Android settings, then try again.");return;}
   gpsListener=new android.location.LocationListener(){
    @Override public void onLocationChanged(android.location.Location l){
     if(gpsListener!=this)return;
     if(l==null||!l.hasAccuracy())return;
     long age=android.os.SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos();
     if(age<0||age>15000000000L)return;
     JSONObject j=new JSONObject();try{
      j.put("lat",l.getLatitude());j.put("lon",l.getLongitude());j.put("accuracy",l.getAccuracy());j.put("time",l.getTime());
      if(l.hasAltitude())j.put("altitude",l.getAltitude());
     }catch(JSONException ignored){}
     stopGps();navEvent("ll-gps",j);
    }
    @Override public void onProviderEnabled(String p){}
    @Override public void onProviderDisabled(String p){stopGps();navStatus("ll-gps","Satellite location was disabled.");}
    @Override public void onStatusChanged(String p,int status,Bundle extras){}
   };
   gpsManager.requestLocationUpdates(android.location.LocationManager.GPS_PROVIDER,0,0,gpsListener,android.os.Looper.getMainLooper());
   gpsTimeout=()->{stopGps();navStatus("ll-gps","No fresh satellite fix within 60 seconds. Try outdoors with a clear view of the sky.");};
   navHandler.postDelayed(gpsTimeout,60000);
   navStatus("ll-gps","Acquiring a fresh satellite fix…");
  }catch(Exception e){stopGps();navStatus("ll-gps","GPS unavailable. Check precise location permission and system settings.");}
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
  super.onRequestPermissionsResult(code,permissions,results);
  if(code==GPS_PERMISSION){
   if(checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED)startGps();
   else navStatus("ll-gps","Precise location permission is required for satellite GPS.");
  }
 }
 private void stopCompass(){
  if(compassManager!=null&&compassListener!=null)compassManager.unregisterListener(compassListener);
  compassListener=null;
 }
 private void startCompass(){
  if(!onMapPage())return;stopCompass();
  compassManager=(android.hardware.SensorManager)getSystemService(SENSOR_SERVICE);
  android.hardware.Sensor sensor=compassManager==null?null:compassManager.getDefaultSensor(android.hardware.Sensor.TYPE_ROTATION_VECTOR);
  if(sensor==null){navStatus("ll-compass","Magnetic compass sensor unavailable.");return;}
  compassListener=new android.hardware.SensorEventListener(){
   long last=0;
   @Override public void onAccuracyChanged(android.hardware.Sensor s,int accuracy){}
   @Override public void onSensorChanged(android.hardware.SensorEvent e){
    if(compassListener!=this)return;
    if(!onMapPage()){stopCompass();return;}
    long now=android.os.SystemClock.elapsedRealtime();if(now-last<250)return;last=now;
    float[] matrix=new float[9],adjusted=new float[9],angles=new float[3];
    android.hardware.SensorManager.getRotationMatrixFromVector(matrix,e.values);
    int x=android.hardware.SensorManager.AXIS_X,y=android.hardware.SensorManager.AXIS_Y;
    switch(getWindowManager().getDefaultDisplay().getRotation()){
     case android.view.Surface.ROTATION_90:x=android.hardware.SensorManager.AXIS_Y;y=android.hardware.SensorManager.AXIS_MINUS_X;break;
     case android.view.Surface.ROTATION_180:x=android.hardware.SensorManager.AXIS_MINUS_X;y=android.hardware.SensorManager.AXIS_MINUS_Y;break;
     case android.view.Surface.ROTATION_270:x=android.hardware.SensorManager.AXIS_MINUS_Y;y=android.hardware.SensorManager.AXIS_X;break;
    }
    if(!android.hardware.SensorManager.remapCoordinateSystem(matrix,x,y,adjusted))return;
    android.hardware.SensorManager.getOrientation(adjusted,angles);
    double bearing=(Math.toDegrees(angles[0])+360)%360;
    JSONObject j=new JSONObject();try{j.put("heading",bearing);j.put("accuracy",e.accuracy);}catch(JSONException ignored){}navEvent("ll-compass",j);
   }
  };
  if(!compassManager.registerListener(compassListener,sensor,android.hardware.SensorManager.SENSOR_DELAY_UI)){stopCompass();navStatus("ll-compass","Compass could not start.");}
 }
 @Override protected void onPause(){inferenceResumed=false;refreshInferenceScreen();stopGps();stopCompass();navStatus("ll-nav-paused","Sensors stopped; tap to restart.");super.onPause();}

 private void readerFullscreen(boolean on){readerFullscreen=on;getWindow().getDecorView().setSystemUiVisibility(on?(android.view.View.SYSTEM_UI_FLAG_FULLSCREEN|android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY):0);}

 private ValueCallback<Uri[]> picker;

 // Only a user-selected public web URL leaves the offline app, via the system browser.
 static boolean openExternal(Activity owner, Uri uri) {
  if(uri==null||uri.getHost()==null||uri.getUserInfo()!=null||uri.getHost().endsWith(".reference.local")||!("https".equals(uri.getScheme())||"http".equals(uri.getScheme())))return false;
  try{Intent i=new Intent(Intent.ACTION_VIEW,uri);i.addCategory(Intent.CATEGORY_BROWSABLE);owner.startActivity(i);return true;}
  catch(Exception e){Toast.makeText(owner,"No browser available for this link",Toast.LENGTH_SHORT).show();return false;}
 }
 @Override protected void onResume(){super.onResume();inferenceResumed=true;refreshInferenceScreen();if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('ll-zim-refresh'));",null);}
 // Read-only AI retrieval from the same linked originals used by KiwixActivity.
 private final java.util.concurrent.atomic.AtomicBoolean zimSearchBusy=new java.util.concurrent.atomic.AtomicBoolean(false);
 private static final int AI_ZIM_BOOK_LIMIT=6;
 private static String zimStem(String w){
  if(w.length()>4&&w.endsWith("ies"))return w.substring(0,w.length()-3)+"y";
  if(w.length()>5&&w.endsWith("ing"))return w.substring(0,w.length()-3);
  if(w.length()>4&&w.endsWith("ed"))return w.substring(0,w.length()-2);
  if(w.length()>3&&w.endsWith("s")&&!w.endsWith("ss"))return w.substring(0,w.length()-1);
  return w;
 }
 private static int wordMatches(String text,String[] terms){
  HashSet<String> present=new HashSet<>();
  for(String w:text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))if(!w.isEmpty())present.add(zimStem(w));
  HashSet<String> matched=new HashSet<>();
  for(String term:terms)for(String w:term.split("[^a-z0-9]+"))if(!w.isEmpty()&&present.contains(zimStem(w)))matched.add(zimStem(w));
  return matched.size();
 }
 private static String zimExcerpt(String text,String[] terms){
  String clean=text.replaceAll("\\s+"," ").trim();
  if(clean.length()<=700)return clean;
  // Rank overlapping windows rather than always returning the article introduction.
  int best=0,score=-1;
  for(int i=0;i<Math.min(clean.length(),160000);i+=350){
   int end=Math.min(clean.length(),i+700);
   int rank=wordMatches(clean.substring(i,end),terms);
   if(rank>score){score=rank;best=i;}
  }
  int from=best==0?0:clean.indexOf(' ',best);
  if(from<0||from>=clean.length())from=best;else if(from>0)from++;
  int end=Math.min(clean.length(),from+700);
  if(end<clean.length()){int space=clean.lastIndexOf(' ',end);if(space>from)end=space;}
  return (from>0?"…":"")+clean.substring(from,end)+(end<clean.length()?"…":"");
 }
 private WebResourceResponse searchZims(String query){
  JSONArray hits=new JSONArray(),diagnostics=new JSONArray();JSONObject result=new JSONObject();
  int searched=0,failed=0,total=0;boolean partial=false;
  boolean locked=zimSearchBusy.compareAndSet(false,true);
  try{
   if(!locked)throw new IOException("Kiwix search already running");
   if(!ZimArchive.AVAILABLE||query==null||query.trim().isEmpty()||query.length()>160)throw new IOException("Kiwix search unavailable");
   String[] terms=query.toLowerCase(Locale.ROOT).trim().split("\\s+");
   android.content.SharedPreferences prefs=getSharedPreferences("linked-zims",MODE_PRIVATE);
   ArrayList<JSONObject> books=new ArrayList<>();
   for(String id:prefs.getAll().keySet()){
    if(!validId(id))continue;
    try{JSONObject r=new JSONObject(prefs.getString(id,""));r.put("id",id);books.add(r);}catch(Exception ignored){}
   }
   total=books.size();
   books.sort((a,b)->{
    int score=Integer.compare(wordMatches(b.optString("title")+" "+b.optString("name"),terms),wordMatches(a.optString("title")+" "+a.optString("name"),terms));
    return score!=0?score:a.optString("name").compareToIgnoreCase(b.optString("name"));
   });
   ArrayList<JSONObject> ranked=new ArrayList<>();long deadline=android.os.SystemClock.elapsedRealtime()+6500;
   HashSet<String> searchedFiles=new HashSet<>();HashSet<String> matchedArticles=new HashSet<>();int skipped=0;
   for(JSONObject book:books){
    if(searched+failed>=AI_ZIM_BOOK_LIMIT||android.os.SystemClock.elapsedRealtime()>=deadline||pdfImportClosed){partial=true;break;}
    long handle=0;
    String stage="Open file";
    String bookName=book.optString("title").trim().isEmpty()?book.optString("name"):book.optString("title");
    try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(Uri.parse(book.getString("uri")),"r")){
     if(fd==null||fd.getLength()<=0)throw new IOException("Archive unavailable");
     String identity=documentIdentity(Uri.parse(book.getString("uri")));
     if(searchedFiles.contains(identity)){skipped++;continue;}
     stage="Open archive";
     handle=ZimArchive.open(fd.getParcelFileDescriptor().getFd(),fd.getStartOffset(),fd.getLength());
     if(handle==0)throw new IOException("Archive could not be opened");
     stage="Search index";
     ArrayList<String> alternatives=new ArrayList<>(Arrays.asList(terms));
     alternatives.sort((a,b)->Integer.compare(b.length(),a.length()));
     alternatives.add(0,query);
     byte[][] matches=null;
     boolean usable=false;
     String searchMode="No usable index";
     for(String term:new LinkedHashSet<>(alternatives)){
      if(android.os.SystemClock.elapsedRealtime()>=deadline){partial=true;break;}
      byte[][] attempt=ZimArchive.search(handle,ZimArchive.encode(term),4);
      if(attempt==null||attempt.length<1||(attempt.length-1)%2!=0)continue;
      String mode=ZimArchive.decode(attempt[0]);
      if(!"Title index unavailable".equals(mode)){usable=true;searchMode=mode;}
      if(attempt.length>1){matches=attempt;break;}
     }
     if(!usable)throw new IOException(searchMode);
     if(matches==null)matches=new byte[][]{ZimArchive.encode(searchMode)};
     int before=ranked.size();
     stage="Read article";
     for(int i=1;i+1<matches.length;i+=2){
      if(android.os.SystemClock.elapsedRealtime()>=deadline){partial=true;break;}
      try{
       String path=ZimArchive.decode(matches[i]),title=ZimArchive.decode(matches[i+1]);
       byte[][] entry=ZimArchive.read(handle,ZimArchive.encode(path));
       if(entry==null||entry.length!=2||!ZimArchive.decode(entry[0]).toLowerCase(Locale.ROOT).startsWith("text/html"))continue;
       String html=new String(entry[1],0,Math.min(entry[1].length,240000),java.nio.charset.StandardCharsets.UTF_8);
       html=html.replaceAll("(?is)<(script|style|head)\\b[^>]*>.*?</\\1\\s*>"," ");
       String plain=android.text.Html.fromHtml(html,android.text.Html.FROM_HTML_MODE_LEGACY).toString();
       String excerpt=zimExcerpt(plain,terms);
       int titleMatches=wordMatches(title,terms),bodyMatches=wordMatches(excerpt,terms);
       int coverage=wordMatches(title+" "+excerpt,terms);
       if(coverage<Math.min(2,terms.length)||excerpt.length()<40)continue;
       int rank=4*coverage+3*titleMatches+bodyMatches;
       String articleKey=book.optString("name").toLowerCase(Locale.ROOT)+"|"+book.optLong("size")+"|"+path+"|"+excerpt;
       if(!matchedArticles.add(articleKey))continue;
       JSONObject hit=new JSONObject();hit.put("id",book.getString("id"));hit.put("path",path);hit.put("title",title);hit.put("book",book.optString("title").trim().isEmpty()?book.optString("name"):book.optString("title"));hit.put("text",excerpt);hit.put("rank",rank);ranked.add(hit);
      }catch(Exception ignored){}
     }
     searched++;searchedFiles.add(identity);
     JSONObject d=new JSONObject();d.put("book",bookName);d.put("status",ranked.size()>before?"Matching article found":searchMode+" — no relevant excerpt");diagnostics.put(d);
    }catch(Exception e){failed++;JSONObject d=new JSONObject();d.put("book",bookName);String msg=String.valueOf(e.getMessage()).toLowerCase(Locale.ROOT);
     String reason=stage.equals("Open file")?(e instanceof SecurityException||msg.contains("permission")||msg.contains("denial")?"Access expired — relink book":msg.contains("missing")||msg.contains("not found")||msg.contains("child of")?"Original file missing or moved — relink book":"Original file unavailable — check storage"):stage.equals("Search index")?"Search index unavailable":stage.equals("Open archive")?"Archive could not be opened":"Article unavailable";
     d.put("status",reason);diagnostics.put(d);}finally{if(handle!=0)ZimArchive.close(handle);}
   }
   ranked.sort((a,b)->Integer.compare(b.optInt("rank"),a.optInt("rank")));
   HashSet<String> selectedBooks=new HashSet<>();
   ArrayList<JSONObject> extra=new ArrayList<>();
   for(JSONObject hit:ranked){
    if(selectedBooks.add(hit.optString("id"))&&hits.length()<4)hits.put(hit);
    else extra.add(hit);
   }
   for(JSONObject hit:extra){if(hits.length()>=4)break;hits.put(hit);}
   result.put("skipped",skipped);
  }catch(Exception e){partial=true;try{result.put("error",String.valueOf(e.getMessage()));}catch(JSONException ignored){}}
  finally{if(locked)zimSearchBusy.set(false);}
  try{result.put("hits",hits);result.put("diagnostics",diagnostics);result.put("searched",searched);result.put("total",total);result.put("failed",failed);result.put("partial",partial||searched+failed+result.optInt("skipped")<total);}catch(JSONException ignored){}
  return json(result);
 }
 private long openLinkedZim(String id)throws Exception{
  if(!ZimArchive.AVAILABLE||!validId(id))throw new IOException("Invalid archive");
  JSONObject r=new JSONObject(getSharedPreferences("linked-zims",MODE_PRIVATE).getString(id,""));
  try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(Uri.parse(r.getString("uri")),"r")){
   if(fd==null||fd.getLength()<=0)throw new IOException("Original archive unavailable");
   long h=ZimArchive.open(fd.getParcelFileDescriptor().getFd(),fd.getStartOffset(),fd.getLength());
   if(h==0)throw new IOException("Archive unavailable");return h;
  }
 }
 private WebResourceResponse listZimPdfs(String id){
  JSONObject result=new JSONObject();JSONArray files=new JSONArray();long h=0;
  try{
   h=openLinkedZim(id);byte[][] rows=ZimArchive.listPdfs(h);
   if(rows==null||rows.length<1||(rows.length-1)%3!=0)throw new IOException("Invalid archive catalogue");
   result.put("status",ZimArchive.decode(rows[0]));
   for(int i=1;i<rows.length;i+=3){
    JSONObject item=new JSONObject();item.put("path",ZimArchive.decode(rows[i]));item.put("name",ZimArchive.decode(rows[i+1]));item.put("size",Long.parseLong(ZimArchive.decode(rows[i+2])));files.put(item);
   }
  }catch(Exception e){try{result.put("error","Archive PDF catalogue unavailable");}catch(JSONException ignored){}}
  finally{if(h!=0)ZimArchive.close(h);}
  try{result.put("files",files);}catch(JSONException ignored){}
  return json(result);
 }
 private WebResourceResponse listZims(){
  JSONArray arr=new JSONArray();
  android.content.SharedPreferences prefs=getSharedPreferences("linked-zims",MODE_PRIVATE);
  for(String id:prefs.getAll().keySet()){
   if(!validId(id))continue;
   try{
    JSONObject r=new JSONObject(prefs.getString(id,""));JSONObject out=new JSONObject();
    out.put("id",id);out.put("name",r.optString("name"));out.put("title",r.optString("title"));out.put("size",r.optLong("size",-1));
    boolean available=false;try(ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(Uri.parse(r.getString("uri")),"r")){available=fd!=null;}catch(Exception ignored){}
    out.put("available",available);arr.put(out);
   }catch(Exception ignored){}
  }
  return json(arr);
 }
 private android.content.SharedPreferences maps(){return getSharedPreferences("linked-maps",MODE_PRIVATE);}
 private JSONObject mapRecord(String id){
  if(!validId(id))return null;
  try{return new JSONObject(maps().getString(id,""));}catch(Exception e){return null;}
 }
 private long mapLength(android.content.res.AssetFileDescriptor fd)throws IOException{
  long n=fd.getLength();
  if(n<127||fd.getStartOffset()<0||fd.getStartOffset()>Long.MAX_VALUE-n)throw new IOException("Map length unavailable; choose a local file");
  return n;
 }
 private JSONObject inspectMap(Uri uri)throws Exception{
  try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(uri,"r")){
   if(fd==null)throw new IOException("Map unavailable");
   long size=mapLength(fd);
   try(FileInputStream in=fd.createInputStream()){
    in.getChannel().position(fd.getStartOffset());
    byte[] h=new byte[127];int n=0,k;
    while(n<h.length&&(k=in.read(h,n,h.length-n))>0)n+=k;
    if(n!=127||!new String(h,0,7,java.nio.charset.StandardCharsets.US_ASCII).equals("PMTiles")||h[7]!=3||(h[99]<1||h[99]>4))throw new IOException("Choose a PMTiles v3 MVT, PNG, JPEG or WebP map");
    java.nio.ByteBuffer b=java.nio.ByteBuffer.wrap(h).order(java.nio.ByteOrder.LITTLE_ENDIAN);
    for(int pos=8;pos<=56;pos+=16){long offset=b.getLong(pos),length=b.getLong(pos+8);if(offset<0||length<0||offset>size||length>size-offset)throw new IOException("Invalid map archive bounds");}
    if(b.getLong(8)<127||b.getLong(16)<=0||b.getLong(8)+b.getLong(16)>16384)throw new IOException("Invalid PMTiles root directory");
    double west=b.getInt(102)/1e7,south=b.getInt(106)/1e7,east=b.getInt(110)/1e7,north=b.getInt(114)/1e7;
    int min=h[100]&255,max=h[101]&255,zoom=h[118]&255;
    if(west< -180||east>180||south< -90||north>90||west>=east||south>=north||min>max||max>24||zoom>24)throw new IOException("Invalid map coordinates or zoom");
    JSONObject r=new JSONObject();r.put("size",size);r.put("tileType",(int)h[99]);r.put("west",west);r.put("south",south);r.put("east",east);r.put("north",north);r.put("minZoom",min);r.put("maxZoom",max);r.put("zoom",zoom);r.put("lat",b.getInt(123)/1e7);r.put("lon",b.getInt(119)/1e7);return r;
   }
  }
 }
 private WebResourceResponse listMaps(){
  JSONArray arr=new JSONArray();
  for(String id:maps().getAll().keySet()){
   JSONObject r=mapRecord(id);if(r==null)continue;
   try{
    JSONObject out=new JSONObject(r.toString());out.remove("uri");out.put("id",id);
    boolean ready=false;
    try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(Uri.parse(r.getString("uri")),"r")){
     ready=fd!=null&&mapLength(fd)==r.getLong("size");
    }catch(Exception ignored){}
    out.put("available",ready);arr.put(out);
   }catch(Exception ignored){}
  }
  return json(arr);
 }
 private void notifyMaps(String message){
  if(web!=null&&!pdfImportClosed)web.evaluateJavascript("window.dispatchEvent(new CustomEvent('ll-native-maps',{detail:"+JSONObject.quote(message)+"}));",null);
 }
 private void pickMaps(){
  if(pdfImportBusy)return;
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
  i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
  LibraryFolders.initial(this,i,LibraryFolders.MAP);
  try{startActivityForResult(i,PICK_MAPS);}catch(Exception e){notifyMaps("Map picker unavailable");}
 }
 private void importMaps(Intent data){importMaps(data,null);}
 private void scanMapFolder(boolean change){
  if(pdfImportBusy)return;
  Uri tree=LibraryFolders.saved(this,LibraryFolders.MAP);
  if(!change&&tree!=null){importMaps(null,tree);return;}
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);LibraryFolders.initial(this,i,LibraryFolders.MAP);
  try{startActivityForResult(i,PICK_MAP_FOLDER);}catch(Exception e){notifyMaps("Map folder picker unavailable");}
 }
 private void importMaps(Intent data,Uri tree){
  if(pdfImportBusy||pdfImportClosed)return;
  ArrayList<Uri> files=new ArrayList<>();
  if(data!=null&&data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount()&&i<100;i++)files.add(data.getClipData().getItemAt(i).getUri());}
  else if(data!=null&&data.getData()!=null)files.add(data.getData());
  if(tree==null&&files.isEmpty()){notifyMaps("No maps selected");return;}
  pdfImportBusy=true;notifyMaps("Checking map archives…");
  pdfImports.execute(()->{
   int linked=0,failed=0;String reason="";
   if(tree!=null)try{
    Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
    try(Cursor c=getContentResolver().query(children,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE},null,null,null)){
     if(c==null)throw new IOException("Cannot list map folder");
     int seen=0;while(c.moveToNext()&&seen++<500&&files.size()<100){String n=c.getString(1);if(n!=null&&n.toLowerCase(Locale.ROOT).endsWith(".pmtiles")&&!DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2)))files.add(DocumentsContract.buildDocumentUriUsingTree(tree,c.getString(0)));}
    }
    if(files.isEmpty())reason="No PMTiles files found";
   }catch(Exception e){failed++;reason="Map folder unavailable; use Change Map Folder";}
   for(Uri uri:files){
    if(pdfImportClosed)break;
    try{
     if(!"content".equals(uri.getScheme()))throw new IOException("Select a local file");
     String name="";try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}
     if(name==null||!name.toLowerCase(Locale.ROOT).endsWith(".pmtiles"))throw new IOException("Only .pmtiles files are supported");
     JSONObject r=inspectMap(uri);String id=null;
     for(String key:maps().getAll().keySet()){JSONObject prev=mapRecord(key);if(prev!=null&&documentIdentity(uri).equals(documentIdentity(Uri.parse(prev.optString("uri"))))){id=key;break;}}
     if(tree==null)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
     r.put("name",name);r.put("uri",uri.toString());if(tree!=null)r.put("tree",tree.toString());
     if(id==null)id=UUID.randomUUID().toString();
     if(!maps().edit().putString(id,r.toString()).commit())throw new IOException("Could not save map link");
     linked++;
    }catch(Exception e){failed++;reason=e.getMessage()==null?"Map unavailable":e.getMessage();}
   }
   final String msg=linked+" map(s) linked · "+failed+" failed"+(reason.isEmpty()?"":" · "+reason);
   runOnUiThread(()->{pdfImportBusy=false;notifyMaps(msg);});
  });
 }
 private void unlinkMap(String id){
  JSONObject r=mapRecord(id);if(r==null)return;
  // Do not delete the original or release a grant potentially shared by another library.
  if(maps().edit().remove(id).commit())notifyMaps("Map unlinked; original file unchanged");
 }
 private WebResourceResponse mapBytes(WebResourceRequest request,String id){
  JSONObject r=mapRecord(id);if(r==null)return error(404,"Map not linked");
  String range=null;for(Map.Entry<String,String> e:request.getRequestHeaders().entrySet())if("Range".equalsIgnoreCase(e.getKey()))range=e.getValue();
  String first=request.getUrl().getQueryParameter("start"),last=request.getUrl().getQueryParameter("end");
  if(first!=null&&last!=null){String explicit="bytes="+first+"-"+last;if(range!=null&&!range.equals(explicit))return error(416,"Conflicting byte ranges");range=explicit;}
  if(range==null)return error(416,"Byte range required");
  android.content.res.AssetFileDescriptor fd=null;FileInputStream in=null;
  try{
   java.util.regex.Matcher m=java.util.regex.Pattern.compile("bytes=([0-9]+)-([0-9]+)").matcher(range);
   if(!m.matches())return error(416,"Invalid byte range");
   long start=Long.parseLong(m.group(1)),end=Long.parseLong(m.group(2));
   fd=getContentResolver().openAssetFileDescriptor(Uri.parse(r.getString("uri")),"r");
   if(fd==null)return error(404,"Original map unavailable");
   long size=mapLength(fd);
   if(size!=r.getLong("size")){fd.close();return error(409,"Map changed; relink it");}
   end=Math.min(end,size-1);
   if(start>=size||end<start||end-start>=8388608){fd.close();return error(416,"Range outside map or too large");}
   long absolute=fd.getStartOffset()+start;
   android.os.ParcelFileDescriptor dup=android.os.ParcelFileDescriptor.dup(fd.getFileDescriptor());
   in=new android.os.ParcelFileDescriptor.AutoCloseInputStream(dup);
   fd.close();fd=null;
   final long count=end-start+1;
   final java.nio.channels.FileChannel channel=in.getChannel();
   InputStream bounded=new FilterInputStream(in){
    long remaining=count,position=absolute;
    @Override public int read()throws IOException{byte[] one=new byte[1];int n=read(one,0,1);return n<0?-1:one[0]&255;}
    @Override public int read(byte[] b,int off,int len)throws IOException{
     if(len==0)return 0;if(remaining==0)return -1;
     int n=channel.read(java.nio.ByteBuffer.wrap(b,off,(int)Math.min(remaining,len)),position);
     if(n<0)throw new EOFException("Short map range");
     if(n>0){position+=n;remaining-=n;}return n;
    }
   };
   Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");headers.put("Accept-Ranges","bytes");headers.put("Content-Range","bytes "+start+"-"+end+"/"+size);headers.put("Content-Length",Long.toString(count));headers.put("X-Content-Type-Options","nosniff");
   return new WebResourceResponse("application/octet-stream",null,206,"Partial Content",headers,bounded);
  }catch(Exception e){try{if(in!=null)in.close();else if(fd!=null)fd.close();}catch(IOException ignored){}return error(404,"Map unavailable; relink local file");}
 }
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
 private WebResourceResponse json(Object data) {
  return new WebResourceResponse("application/json","UTF-8",200,"OK",
    Collections.singletonMap("Cache-Control","no-store"),
    new ByteArrayInputStream(data.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));
 }
 private WebResourceResponse listResources(){
  JSONArray arr=new JSONArray();
  for(String id:resources().getAll().keySet()){
   JSONObject r=record(id);if(r==null||!validId(id))continue;
   try{JSONObject out=new JSONObject();out.put("id",id);out.put("name",r.getString("name"));out.put("size",r.optLong("size",-1));
    boolean available=false;try(ParcelFileDescriptor fd=getContentResolver().openFileDescriptor(Uri.parse(r.getString("uri")),"r")){available=fd!=null;}catch(Exception ignored){}
    out.put("available",available);arr.put(out);}catch(JSONException ignored){}
  }
  return json(arr);
 }
 private void pickResources(boolean multiple){
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);
  i.setType("application/pdf");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
  i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
  LibraryFolders.initial(this,i,LibraryFolders.saved(this,LibraryFolders.PDF)!=null?LibraryFolders.PDF:LibraryFolders.REFERENCE);
  try{startActivityForResult(i,multiple?PICK_PDF_BATCH:PICK_RESOURCES);}catch(Exception e){notifyResources("File picker unavailable");}
 }
 private void pickPdfFolder(boolean both){scanPdfFolder(both,false);}
 private void scanPdfFolder(boolean both,boolean change){
  if(pdfImportBusy)return;
  String key=both?LibraryFolders.REFERENCE:LibraryFolders.PDF;
  Uri saved=LibraryFolders.saved(this,key);
  if(!change&&saved!=null){importPdfSelection(new Intent().setData(saved),true,both);return;}
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
  LibraryFolders.initial(this,i,key);
  try{startActivityForResult(i,both?PICK_REFERENCE_FOLDER:PICK_PDF_FOLDER);}catch(Exception e){notifyResources("Folder picker unavailable");}
 }
 private void notifyResources(String message){
  if(web==null||pdfImportClosed)return;
  web.evaluateJavascript("window.dispatchEvent(new CustomEvent('ll-native-resources',{detail:"+JSONObject.quote(message)+"}));",null);
 }
 private String documentIdentity(Uri uri){
  try{return uri.getAuthority()+":"+DocumentsContract.getDocumentId(uri);}
  catch(Exception ignored){return uri.toString();}
 }
 private String existingResource(Uri uri){
  String identity=documentIdentity(uri);
  for(String id:resources().getAll().keySet()){
   JSONObject r=record(id);
   if(r!=null&&identity.equals(documentIdentity(Uri.parse(r.optString("uri")))))return id;
  }
  return null;
 }
 private boolean validPdfHeader(Uri uri)throws IOException{
  try(InputStream in=getContentResolver().openInputStream(uri)){
   if(in==null)return false;
   byte[] header=new byte[1024];int count=0,n;
   while(count<header.length&&(n=in.read(header,count,header.length-count))>0)count+=n;
   for(int j=0;j+5<=count;j++)if(header[j]=='%'&&header[j+1]=='P'&&header[j+2]=='D'&&header[j+3]=='F'&&header[j+4]=='-')return true;
   return false;
  }
 }
 private String addResource(Uri uri){return addResource(uri,null);}
 private synchronized String addResource(Uri uri,Uri tree){
  if(uri==null||!"content".equals(uri.getScheme()))return null;
  try{
   String id=existingResource(uri);
   String name="Document.pdf";long size=-1;
   try(Cursor cursor=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)){
    if(cursor!=null&&cursor.moveToFirst()){if(!cursor.isNull(0))name=cursor.getString(0);if(!cursor.isNull(1))size=cursor.getLong(1);}
   }
   if(!name.toLowerCase(Locale.ROOT).endsWith(".pdf")&&!"application/pdf".equals(getContentResolver().getType(uri)))return null;
   if(!validPdfHeader(uri))return null;
   if(tree==null)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
   JSONObject data=new JSONObject();data.put("uri",uri.toString());data.put("name",name);data.put("size",size);
   if(tree!=null)data.put("tree",tree.toString());
   if(id==null)id=UUID.randomUUID().toString();
   return resources().edit().putString(id,data.toString()).commit()?id:null;
  }catch(Exception e){return null;}
 }
 private void importPdfSelection(Intent data,boolean folder,boolean both){
  if(pdfImportBusy||pdfImportClosed)return;
  final Uri tree=folder?data.getData():null;
  final ArrayList<Uri> files=new ArrayList<>();
  if(!folder){
   if(data.getClipData()!=null){android.content.ClipData clip=data.getClipData();for(int i=0;i<clip.getItemCount()&&i<500;i++)files.add(clip.getItemAt(i).getUri());}
   else if(data.getData()!=null)files.add(data.getData());
  }
  if(tree==null&&files.isEmpty()){notifyResources("No files selected.");return;}
  pdfImportBusy=true;notifyResources("Linking original PDFs…");
  pdfImports.execute(()->{
   int added=0,known=0,failed=0;boolean limited=false,hasZim=false;String error="";
   try{
    if(tree!=null){
     Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
     String[] cols={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};
     try(Cursor cursor=getContentResolver().query(children,cols,null,null,null)){
      if(cursor==null)throw new IOException("Cannot list selected folder");
      int scanned=0;
      while(cursor.moveToNext()){
       if(scanned++>=500){limited=true;break;}
       String name=cursor.getString(1);
       if(name!=null&&name.toLowerCase(Locale.ROOT).endsWith(".zim")&&!DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2)))hasZim=true;
       if(name!=null&&name.toLowerCase(Locale.ROOT).endsWith(".pdf")&&!DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2)))
        files.add(DocumentsContract.buildDocumentUriUsingTree(tree,cursor.getString(0)));
      }
     }
    }
    for(Uri file:files){
     if(pdfImportClosed)break;
     boolean already=existingResource(file)!=null;
     String id=addResource(file,tree);
     if(id==null)failed++;else if(already)known++;else added++;
    }
   }catch(Exception e){failed++;error=e.getMessage()==null?"Cannot access folder":e.getMessage();}
   final String message=added+" linked · "+known+" already linked"+(failed>0?" · "+failed+" failed":"")+(error.isEmpty()?"":": "+error)+(limited?" · Scan limited to 500 entries":"")+(files.isEmpty()&&failed==0?" · No PDF files found":"");
   final boolean openZims=both&&hasZim&&tree!=null;
   runOnUiThread(()->{pdfImportBusy=false;if(!pdfImportClosed){notifyResources(message);if(openZims)startActivity(new Intent(MainActivity.this,KiwixActivity.class).putExtra("reference-folder",tree.toString()));}});
  });
 }
 private String resourceForFilename(String file){
  for(String id:resources().getAll().keySet()){
   JSONObject r=record(id);if(r!=null&&validId(id)&&file.equalsIgnoreCase(r.optString("name")))return id;
  }
  return null;
 }
 private boolean openCataloguePdf(String filename){
  if(filename==null||!filename.toLowerCase(Locale.ROOT).endsWith(".pdf")||filename.contains("/")||filename.contains("\\"))return false;
  String id=resourceForFilename(filename);
  if(id!=null)web.loadUrl("https://"+HOST+"/pdfs/reader.html?native="+Uri.encode(id));
  else{Toast.makeText(this,"PDF not linked. Import the original reference collection first.",Toast.LENGTH_LONG).show();web.loadUrl("https://"+HOST+"/literature.html#native-resources-panel");}
  return true;
 }
 private void unlinkResource(String id){
  if(!validId(id))return;JSONObject r=record(id);if(r==null)return;
  if(resources().edit().remove(id).commit()){
   if(!r.has("tree"))try{getContentResolver().releasePersistableUriPermission(Uri.parse(r.getString("uri")),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
  }
  notifyResources("Resource removed from library. Original file unchanged.");
 }
 // Narrow, read-only bridge: only original PDFs explicitly selected by the user.
 // No arbitrary filesystem paths, network requests, writes or deletion.
 public final class NativePdf {
  @JavascriptInterface public String describeZimPdf(String id,String entry){
   JSONObject result=new JSONObject();long h=0;
   try{
    if(entry==null||entry.isEmpty()||entry.length()>4096)throw new IOException("Invalid archive entry");
    h=openLinkedZim(id);result.put("name",entry.substring(entry.lastIndexOf('/')+1));result.put("size",ZimArchive.pdfSize(h,ZimArchive.encode(entry)));
   }catch(Exception e){try{result.put("error","Embedded PDF unavailable or too large");}catch(JSONException ignored){}}
   finally{if(h!=0)ZimArchive.close(h);}
   return result.toString();
  }
  @JavascriptInterface public String readZimChunk(String id,String entry,double offset,int count){
   if(entry==null||entry.isEmpty()||entry.length()>4096||offset<0||!Double.isFinite(offset)||offset!=Math.floor(offset)||offset>536870912||count<1||count>524288)return "!Invalid PDF range";
   long h=0;
   try{h=openLinkedZim(id);return android.util.Base64.encodeToString(ZimArchive.pdfRange(h,ZimArchive.encode(entry),(long)offset,count),android.util.Base64.NO_WRAP);}
   catch(Exception e){return "!Cannot read embedded PDF";}
   finally{if(h!=0)ZimArchive.close(h);}
  }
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
  if(p.equals("/native/zims.json"))return listZims();
  if(p.equals("/native/zim-pdfs.json"))return listZimPdfs(request.getUrl().getQueryParameter("id"));
  if(p.equals("/native/ai-zim-search.json"))return searchZims(u.getQueryParameter("q"));
  if(p.equals("/native/maps.json"))return listMaps();
  if(p.startsWith("/native/map-bytes/"))return mapBytes(request,p.substring("/native/map-bytes/".length()));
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
 private void startKiwix(WebView view,Intent intent){
  // Only the trusted guide WebView supplies a display preference; archives
  // remain isolated with no JavaScript bridge.
  if(view==null){startActivity(intent);return;}
  view.evaluateJavascript("(function(){try{return localStorage.getItem('display-mode')||'';}catch(e){return '';}})()",value->{
   if(isFinishing()||isDestroyed())return;
   try{String mode=new JSONArray("["+value+"]").optString(0,"");if(mode.equals("mode-nv")||mode.equals("mode-day")||mode.equals("mode-hc")||mode.isEmpty())intent.putExtra("display-mode",mode);}catch(Exception ignored){}
   startActivity(intent);
  });
 }
 private void printEmergencyCard(WebView view){
  try{
   Uri current=Uri.parse(view.getUrl()==null?"":view.getUrl());
   if(!isLocal(current))return;
   String path=current.getPath();
   String job;
   if("/quick-reference.html".equals(path))job="Last Light Quick Reference Sheet";
   else if("/print-essentials.html".equals(path))job="Last Light Emergency Step Cards";
   else if("/cards.html".equals(path))job="Last Light Wallet Cards";
   else if("/skills.html".equals(path))job="Last Light Practical Skills";
   else if("/index-print.html".equals(path))job="Last Light Master Index";
   else if("/gear.html".equals(path))job="Last Light Gear Checklist";
   else if("/home.html".equals(path)||"/tools.html".equals(path)||"/index.html".equals(path)||"/".equals(path))job="Last Light Reference";
   else if(path!=null&&path.matches("/sections/[a-z0-9-]+\\.html"))job="Last Light Guide Section";
   else {Toast.makeText(this,"Printing is not available for this page.",Toast.LENGTH_SHORT).show();return;}
   android.print.PrintManager manager=(android.print.PrintManager)getSystemService(PRINT_SERVICE);
   if(manager==null)throw new IllegalStateException("Print service unavailable");
   android.print.PrintAttributes attrs=new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.NA_LETTER).setColorMode(android.print.PrintAttributes.COLOR_MODE_MONOCHROME).build();
   manager.print(job,view.createPrintDocumentAdapter(job),attrs);
  }catch(Exception e){Toast.makeText(this,"Printing unavailable. Check Android print services.",Toast.LENGTH_LONG).show();}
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
  final boolean embeddedOnly=this instanceof EmbeddedPdfActivity;
  if(!embeddedOnly){localBunker=new LocalBunker(this,this::refreshInferenceScreen);web.addJavascriptInterface(localBunker,"LastLightAI");}
  web.setWebViewClient(new WebViewClient(){
   @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap favicon){stopGps();stopCompass();if(localBunker!=null)localBunker.cancel();super.onPageStarted(view,url,favicon);}
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){return asset(req);}
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    if(isLocal(req.getUrl())){
     String path=req.getUrl().getPath();
     if(req.isForMainFrame()&&"/native/reader-fullscreen/on".equals(path)){readerFullscreen(true);return true;}
     if(req.isForMainFrame()&&"/native/reader-fullscreen/off".equals(path)){readerFullscreen(false);return true;}
     if(req.isForMainFrame()&&readerFullscreen)readerFullscreen(false);
     if(embeddedOnly){
      if(req.isForMainFrame()&&"/native/return-to-kiwix".equals(path)){finish();return true;}
      return !"/pdfs/reader.html".equals(path);
     }
     if(req.isForMainFrame()&&("/native/print-emergency-card".equals(path)||"/native/print-page".equals(path))){if(req.hasGesture())printEmergencyCard(view);return true;}
     if(req.isForMainFrame()&&"/native/select-ai-model".equals(path)){if(req.hasGesture())pickBunkerModel();return true;}
     if(req.isForMainFrame()&&"/native/kiwix-library".equals(path)){startKiwix(view,new Intent(MainActivity.this,KiwixActivity.class));return true;}
     if(req.isForMainFrame()&&path!=null&&path.startsWith("/native/kiwix-open/")){
      String id=path.substring("/native/kiwix-open/".length());
      if(validId(id)){
       Intent intent=new Intent(MainActivity.this,KiwixActivity.class).putExtra("open-id",id);
       String article=req.getUrl().getQueryParameter("article");
       if(article!=null&&!article.isEmpty()&&article.length()<=16384&&article.indexOf('\0')<0)intent.putExtra("open-path",article);
       startKiwix(view,intent);
      }return true;
     }
     if(req.isForMainFrame()&&"/native/scan-zim-folder".equals(path)){startKiwix(view,new Intent(MainActivity.this,KiwixActivity.class).putExtra("scan-folder",true));return true;}
     if(req.isForMainFrame()&&"/native/export-recovery".equals(path)){if(req.hasGesture())exportRecovery();return true;}
     if(req.isForMainFrame()&&"/native/export-waypoints".equals(path)){if(req.hasGesture())exportWaypoints();return true;}
     if(req.isForMainFrame()&&"/native/gps-fix".equals(path)){startGps();return true;}
     if(req.isForMainFrame()&&"/native/gps-stop".equals(path)){stopGps();navStatus("ll-gps","GPS stopped.");return true;}
     if(req.isForMainFrame()&&"/native/compass-start".equals(path)){startCompass();return true;}
     if(req.isForMainFrame()&&"/native/compass-stop".equals(path)){stopCompass();navStatus("ll-compass","Compass stopped.");return true;}
     if(req.isForMainFrame()&&"/native/add-maps".equals(path)){pickMaps();return true;}
     if(req.isForMainFrame()&&"/native/scan-map-folder".equals(path)){scanMapFolder(false);return true;}
     if(req.isForMainFrame()&&"/native/change-map-folder".equals(path)){scanMapFolder(true);return true;}
     if(req.isForMainFrame()&&path!=null&&path.startsWith("/native/unlink-map/")){unlinkMap(path.substring("/native/unlink-map/".length()));return true;}
     if(req.isForMainFrame()&&"/native/add-pdfs".equals(path)){if(!pdfImportBusy)pickResources(false);return true;}
     if(req.isForMainFrame()&&"/native/add-pdf-batch".equals(path)){if(!pdfImportBusy)pickResources(true);return true;}
     if(req.isForMainFrame()&&"/native/scan-pdf-folder".equals(path)){pickPdfFolder(false);return true;}
     if(req.isForMainFrame()&&"/native/scan-reference-folder".equals(path)){pickPdfFolder(true);return true;}
     if(req.isForMainFrame()&&"/native/change-reference-folder".equals(path)){scanPdfFolder(true,true);return true;}
     if(req.isForMainFrame()&&"/native/change-pdf-folder".equals(path)){scanPdfFolder(false,true);return true;}
     if(req.isForMainFrame()&&"/native/change-zim-folder".equals(path)){startKiwix(view,new Intent(MainActivity.this,KiwixActivity.class).putExtra("change-folder",true));return true;}
     if(req.isForMainFrame()&&path!=null&&path.startsWith("/pdfs/")&&path.toLowerCase(Locale.ROOT).endsWith(".pdf")&&openCataloguePdf(path.substring(6)))return true;
     if(req.isForMainFrame()&&"/pdfs/reader.html".equals(path)&&req.getUrl().getQueryParameter("native")==null&&openCataloguePdf(req.getUrl().getQueryParameter("file")))return true;
     if(req.isForMainFrame()&&path!=null&&path.startsWith("/native/unlink/")){unlinkResource(path.substring("/native/unlink/".length()));return true;}
     return false;
    }
    if(!embeddedOnly&&req.isForMainFrame()&&req.hasGesture())openExternal(MainActivity.this,req.getUrl());
    return true;
   }
  });
  if(!embeddedOnly&&android.os.Build.VERSION.SDK_INT>=24){
   ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient(){
    @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req){return asset(req);}
   });
  }
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(embeddedOnly){cb.onReceiveValue(null);return true;}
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
  if(embeddedOnly){String id=getIntent().getStringExtra("zim-id"),entry=getIntent().getStringExtra("zim-entry");if(!validId(id)||entry==null||entry.isEmpty()||entry.length()>4096||entry.indexOf('\0')>=0){finish();return;}web.loadUrl(new Uri.Builder().scheme("https").authority(HOST).path("/pdfs/reader.html").appendQueryParameter("zim",id).appendQueryParameter("entry",entry).appendQueryParameter("embedded","1").appendQueryParameter("theme",getIntent().getStringExtra("reader-theme")==null?"original":getIntent().getStringExtra("reader-theme")).build().toString());}
  else if(state==null||web.restoreState(state)==null)web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==PICK_BUNKER_MODEL){if(result==RESULT_OK&&data!=null&&data.getData()!=null){try{localBunker.select(data.getData());Toast.makeText(this,"Model linked",Toast.LENGTH_SHORT).show();}catch(Exception e){Toast.makeText(this,String.valueOf(e.getMessage()),Toast.LENGTH_LONG).show();}}if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('ll-ai-model'))",null);return;}
  if(request==SAVE_RECOVERY){finishRecovery(result,data);return;}
  if(request==SAVE_WAYPOINTS){finishWaypointExport(result,data);return;}
  if(request==PICK_MAP_FOLDER){if(result==RESULT_OK&&data!=null&&data.getData()!=null){try{LibraryFolders.remember(this,LibraryFolders.MAP,data.getData());importMaps(null,data.getData());}catch(Exception e){notifyMaps("Cannot save map folder access");}}return;}
  if(request==PICK_MAPS){if(result==RESULT_OK&&data!=null)importMaps(data);else notifyMaps("No maps selected");return;}
  if(request==PICK_PDF_FOLDER||request==PICK_PDF_BATCH||request==PICK_REFERENCE_FOLDER){
   if(result==RESULT_OK&&data!=null){try{if(request!=PICK_PDF_BATCH)LibraryFolders.remember(this,request==PICK_REFERENCE_FOLDER?LibraryFolders.REFERENCE:LibraryFolders.PDF,data.getData());importPdfSelection(data,request!=PICK_PDF_BATCH,request==PICK_REFERENCE_FOLDER);}catch(Exception e){notifyResources("Cannot save reference folder access");}}else notifyResources("No files selected.");
   return;
  }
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
 @Override public void onBackPressed(){if(readerFullscreen){readerFullscreen(false);if(web!=null)web.evaluateJavascript("document.getElementById('exit-full')?.click()",null);return;}if(this instanceof EmbeddedPdfActivity){finish();return;}if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){inferenceResumed=false;refreshInferenceScreen();if(localBunker!=null)localBunker.close();if(web!=null)web.removeJavascriptInterface("LastLightAI");stopGps();stopCompass();pdfImportClosed=true;pdfImports.shutdown();if(picker!=null){picker.onReceiveValue(null);picker=null;}if(web!=null){web.removeJavascriptInterface("LastLightPdf");web.destroy();web=null;}super.onDestroy();}
}
