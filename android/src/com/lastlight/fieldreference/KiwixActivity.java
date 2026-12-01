package com.lastlight.fieldreference;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.DocumentsContract;
import android.content.ClipData;
import android.webkit.*;
import android.widget.*;
import android.view.View;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class KiwixActivity extends Activity {
    private static final int PICK_ZIM=73, PICK_FOLDER=74;
    private static final int MAX_SCAN_DOCUMENTS=500;
    private static final int BG=0xff101a14, GOLD=0xffc9a94e, FG=0xffeee9dc;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Object archiveLock=new Object();
    private SharedPreferences books, positions;
    private LinearLayout root, bar, list;
    private TextView status, heading;
    private WebView viewer;
    private long handle;
    private String currentId, host;
    private volatile boolean closed=false;
    private boolean loading=false, searching=false;
    private AlertDialog searchDialog;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        books=getSharedPreferences("linked-zims",MODE_PRIVATE);
        positions=getSharedPreferences("zim-positions",MODE_PRIVATE);
        showLibrary();
    }
    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView label(String s,int size){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(FG);t.setPadding(dp(12),dp(8),dp(12),dp(8));return t;
    }
    private Button button(String s,Runnable action){
        Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(GOLD);b.setOnClickListener(v->action.run());return b;
    }
    private void shell(String title){
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(BG);
        bar=new LinearLayout(this);bar.setGravity(android.view.Gravity.CENTER_VERTICAL);
        heading=label(title,18);heading.setSingleLine(true);heading.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.addView(heading,new LinearLayout.LayoutParams(0,dp(52),1));
        root.addView(bar);status=label("",13);root.addView(status);setContentView(root);
    }
    private void tell(String msg){if(!closed&&status!=null)status.setText(msg);}
    private void showLibrary(){
        if(closed||searching)return;
        if(viewer!=null){viewer.stopLoading();viewer.destroy();viewer=null;}
        synchronized(archiveLock){releaseLocked();}
        shell("Kiwix Library");
        bar.addView(button("Back",this::finish));
        LinearLayout add=new LinearLayout(this);
        add.addView(button("+ Add Books",this::pick),new LinearLayout.LayoutParams(0,-2,1));
        add.addView(button("Scan Folder",this::pickFolder),new LinearLayout.LayoutParams(0,-2,1));
        root.addView(add);
        ScrollView sc=new ScrollView(this);list=new LinearLayout(this);list.setOrientation(LinearLayout.VERTICAL);sc.addView(list);root.addView(sc,new LinearLayout.LayoutParams(-1,0,1));
        if(!ZimArchive.AVAILABLE){tell("Native Kiwix engine not included in this build.");return;}
        refresh();
    }
    private JSONObject record(String id){
        try{return new JSONObject(books.getString(id,""));}catch(Exception e){return null;}
    }
    private void refresh(){
        list.removeAllViews();
        ArrayList<String> ids=new ArrayList<>(books.getAll().keySet());Collections.sort(ids,Comparator.comparing(id->{JSONObject r=record(id);return r==null?"":bookTitle(r).toLowerCase(Locale.ROOT);}));
        int count=0;
        for(String id:ids){
            JSONObject r=record(id);if(r==null)continue;count++;
            LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.VERTICAL);row.setPadding(dp(8),dp(8),dp(8),dp(8));row.setBackgroundColor(0xff19271d);
            TextView title=label(bookTitle(r),18);title.setTypeface(null,android.graphics.Typeface.BOLD);row.addView(title);
            title.setOnClickListener(view->openBook(id));
            long size=r.optLong("size");
            row.addView(label((size>=1000000000L?String.format(Locale.US,"%.2f GB",size/1000000000.0):String.format(Locale.US,"%.1f MB",size/1000000.0))+" · Linked original",12));
            LinearLayout actions=new LinearLayout(this);actions.addView(button(positions.contains(id)?"Continue Reading":"Read",()->openBook(id)));actions.addView(button("Remove",()->remove(id)));row.addView(actions);
            LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.setMargins(dp(8),dp(5),dp(8),dp(5));list.addView(row,p);
        }
        tell(count==0?"Add ZIM books or scan a folder to get started.":"Linked books: "+count+" · No copies created");
    }
    private String bookTitle(JSONObject r){
        String title=r.optString("title","").trim();
        return title.isEmpty()?r.optString("name","Archive").replaceFirst("(?i)\\.zim$",""):title;
    }
    private void pickFolder(){
        if(loading||!ZimArchive.AVAILABLE)return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try{startActivityForResult(i,PICK_FOLDER);}catch(Exception e){tell("Folder picker unavailable");}
    }
    private void pick(){
        if(loading||!ZimArchive.AVAILABLE)return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try{startActivityForResult(i,PICK_ZIM);}catch(Exception e){tell("File picker unavailable");}
    }
    private String displayName(Uri uri){
        try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst()&&!c.isNull(0))return c.getString(0);
        }catch(Exception ignored){}
        return "";
    }
    private static final class Opened {
        final long h, size;
        final String main, title;
        Opened(long h,long size,String main,String title){this.h=h;this.size=size;this.main=main;this.title=title;}
    }
    private Opened inspect(Uri uri)throws IOException{
        try(AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(uri,"r")){
            if(fd==null||fd.getLength()<=0)throw new IOException("File is not locally accessible or has unknown length");
            long h=ZimArchive.open(fd.getParcelFileDescriptor().getFd(),fd.getStartOffset(),fd.getLength());
            if(h==0)throw new IOException("Could not open ZIM");
            try{return new Opened(h,fd.getLength(),ZimArchive.decode(ZimArchive.main(h)),ZimArchive.decode(ZimArchive.title(h)));}
            catch(Exception e){ZimArchive.close(h);throw new IOException("Cannot read archive main article",e);}
        }
    }
    private String identity(Uri uri){
        try{return uri.getAuthority()+":"+DocumentsContract.getDocumentId(uri);}
        catch(Exception e){return uri.toString();}
    }
    private String existingId(Uri uri){
        String keyIdentity=identity(uri);
        for(String key:books.getAll().keySet()){
            JSONObject r=record(key);
            if(r!=null&&keyIdentity.equals(identity(Uri.parse(r.optString("uri")))))return key;
        }
        return null;
    }
    private boolean link(Uri uri,Uri tree,boolean skipKnown)throws Exception{
        if(!"content".equals(uri.getScheme()))throw new IOException("Choose a local file");
        String name=displayName(uri);
        if(!name.toLowerCase(Locale.ROOT).endsWith(".zim"))throw new IOException("Choose a complete .zim file");
        String id=existingId(uri);
        boolean fresh=id==null;
        if(!fresh&&skipKnown)return false;
        Opened o=inspect(uri);
        ZimArchive.close(o.h);
        if(tree==null)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(id==null)id=UUID.randomUUID().toString();
        JSONObject r=new JSONObject();
        r.put("uri",uri.toString());r.put("name",name);r.put("size",o.size);
        if(!o.title.trim().isEmpty())r.put("title",o.title.trim());
        if(tree!=null)r.put("tree",tree.toString());
        if(!books.edit().putString(id,r.toString()).commit())throw new IOException("Could not save library");
        return fresh;
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if((req!=PICK_ZIM&&req!=PICK_FOLDER)||result!=RESULT_OK||data==null||loading)return;
        final Uri folder=req==PICK_FOLDER?data.getData():null;
        final ArrayList<Uri> files=new ArrayList<>();
        if(req==PICK_ZIM){
            ClipData clip=data.getClipData();
            if(clip!=null){for(int n=0;n<clip.getItemCount()&&n<MAX_SCAN_DOCUMENTS;n++)files.add(clip.getItemAt(n).getUri());}
            else if(data.getData()!=null)files.add(data.getData());
        }
        if(folder==null&&files.isEmpty())return;
        loading=true;tell(folder==null?"Checking books…":"Scanning selected folder…");
        worker.execute(()->{
            int added=0,known=0,failed=0;String error="";
            boolean limited=false;
            try{
                if(folder!=null){
                    getContentResolver().takePersistableUriPermission(folder,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    String rootId=DocumentsContract.getTreeDocumentId(folder);
                    Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(folder,rootId);
                    String[] columns={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};
                    try(Cursor c=getContentResolver().query(children,columns,null,null,null)){
                        if(c==null)throw new IOException("Cannot list selected folder");
                        int seen=0;
                        while(c.moveToNext()){
                            if(seen++>=MAX_SCAN_DOCUMENTS){limited=true;break;}
                            String name=c.getString(1),mime=c.getString(2);
                            if(name!=null&&name.toLowerCase(Locale.ROOT).endsWith(".zim")&&!DocumentsContract.Document.MIME_TYPE_DIR.equals(mime))
                                files.add(DocumentsContract.buildDocumentUriUsingTree(folder,c.getString(0)));
                        }
                    }
                }
                for(Uri uri:files){
                    if(closed)break;
                    try{if(link(uri,folder,folder!=null))added++;else known++;}
                    catch(Exception e){failed++;if(error.isEmpty())error=e.getMessage()==null?"Archive unavailable":e.getMessage();}
                }
            }catch(Exception e){failed++;error=e.getMessage()==null?"Folder unavailable":e.getMessage();}
            final String msg=added+" added · "+known+" already linked"+(failed>0?" · "+failed+" failed: "+error:"")+(limited?" · Folder scan limited to 500 entries":"")+(files.isEmpty()&&failed==0?" · No ZIM files found":"");
            runOnUiThread(()->{if(closed)return;loading=false;refresh();tell(msg);});
        });
    }
    private void remove(String id){
        if(loading)return;
        new AlertDialog.Builder(this).setMessage("Remove this library link? The original ZIM will not be deleted.")
            .setNegativeButton("Cancel",null).setPositiveButton("Remove",(d,w)->{
                JSONObject r=record(id);if(r==null)return;
                if(books.edit().remove(id).commit()){
                    positions.edit().remove(id).apply();
                    // A tree permission can serve several books; do not release it when removing one link.
                    if(!r.has("tree"))try{getContentResolver().releasePersistableUriPermission(Uri.parse(r.optString("uri")),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
                }
                refresh();
            }).show();
    }
    private void releaseLocked(){
        if(handle!=0){ZimArchive.close(handle);handle=0;}
        currentId=null;host=null;
    }
    private void openBook(String id){
        if(loading||closed)return;JSONObject r=record(id);if(r==null)return;
        loading=true;tell("Opening original archive…");
        worker.execute(()->{
            try{
                Opened o=inspect(Uri.parse(r.getString("uri")));
                String start=o.main, saved=positions.getString(id,"");
                if(!saved.isEmpty()){try{start=ZimArchive.decode(ZimArchive.canonical(o.h,ZimArchive.encode(saved)));}catch(Exception ignored){}}
                synchronized(archiveLock){if(closed){ZimArchive.close(o.h);return;}releaseLocked();handle=o.h;currentId=id;host="zim-"+id+".reference.local";}
                if(!o.title.trim().isEmpty()&&!o.title.equals(r.optString("title"))){r.put("title",o.title.trim());books.edit().putString(id,r.toString()).apply();}
                String initial=start;runOnUiThread(()->{if(closed)return;loading=false;showReader(bookTitle(r),initial);});
            }catch(Exception e){String msg=e.getMessage();runOnUiThread(()->{if(closed)return;loading=false;tell("Unable to open ZIM: "+msg);});}
        });
    }
    private boolean allowed(Uri u){
        synchronized(archiveLock){return host!=null&&u!=null&&"https".equals(u.getScheme())&&host.equals(u.getHost())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443);}
    }
    private static String path(Uri u)throws IOException{
        String p=u.getPath();if(p==null||p.length()<2||p.length()>16385||p.indexOf('\0')>=0||p.contains("\\"))throw new IOException("Invalid article path");
        for(String part:p.split("/"))if(part.equals("..")||part.equals("."))throw new IOException("Invalid article path");
        return p.substring(1);
    }
    private Uri address(String p){synchronized(archiveLock){return new Uri.Builder().scheme("https").authority(host).path("/"+p).build();}}
    private WebResourceResponse blocked(int code,String msg){
        return new WebResourceResponse("text/plain","UTF-8",code,msg,Collections.emptyMap(),new ByteArrayInputStream(msg.getBytes(StandardCharsets.UTF_8)));
    }
    private WebResourceResponse serve(WebResourceRequest req){
        synchronized(archiveLock){
            if(!allowed(req.getUrl())||!"GET".equals(req.getMethod())||handle==0)return blocked(403,"Offline archive access only");
            try{
                byte[][] entry=ZimArchive.read(handle,ZimArchive.encode(path(req.getUrl())));
                String mime=ZimArchive.decode(entry[0]).split(";",2)[0].trim().toLowerCase(Locale.ROOT);
                // Archive scripts and data are permitted only within this isolated book origin. No native bridge, frames or external access.
                if(mime.equals("application/x-javascript")||mime.equals("text/javascript")||mime.equals("application/javascript")||mime.equals("text/ecmascript")||mime.equals("application/ecmascript"))mime="application/javascript";
                boolean safe=mime.equals("text/html")||mime.equals("text/plain")||mime.equals("text/css")||mime.equals("application/javascript")||mime.equals("application/json")||mime.equals("text/json")||mime.equals("application/manifest+json")||mime.equals("application/xml")||mime.equals("text/xml")||mime.equals("application/wasm")||mime.startsWith("image/")||mime.startsWith("font/")||mime.equals("application/font-woff")||mime.equals("application/vnd.ms-fontobject");
                if(!safe)return blocked(415,"Unsupported archive content");
                Map<String,String> h=new HashMap<>();
                h.put("Content-Security-Policy","default-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; connect-src 'self'; worker-src 'none'; form-action 'none'; base-uri 'self'");
                h.put("X-Content-Type-Options","nosniff");h.put("Cache-Control","no-store");
                return new WebResourceResponse(mime,(mime.startsWith("text/")||mime.equals("application/javascript")||mime.endsWith("json")||mime.endsWith("xml"))?"UTF-8":null,200,"OK",h,new ByteArrayInputStream(entry[1]));
            }catch(Exception e){return blocked(404,"Article or resource unavailable");}
        }
    }
    private void openSearch(){
        if(closed||searching||viewer==null)return;
        final EditText query=new EditText(this);query.setSingleLine(true);query.setHint("Search this book");
        query.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(160)});
        query.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH);
        final LinearLayout input=new LinearLayout(this);input.setPadding(dp(16),dp(8),dp(16),dp(8));input.addView(query,new LinearLayout.LayoutParams(-1,-2));
        final AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Search this book").setView(input)
            .setNegativeButton("Cancel",null).setPositiveButton("Search",null).create();
        dialog.setOnShowListener(d->{
            Runnable submit=()->{
                String text=query.getText().toString().trim();
                if(text.isEmpty()){query.setError("Enter a word or phrase");return;}
                dialog.dismiss();searchBook(text);
            };
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->submit.run());
            query.setOnEditorActionListener((v,id,event)->{if(id==android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH){submit.run();return true;}return false;});
        });
        dialog.show();
    }
    private void searchBook(String query){
        if(searching||viewer==null||closed)return;
        final WebView source=viewer;
        searching=true;
        searchDialog=new AlertDialog.Builder(this).setTitle("Searching offline").setMessage("Using the book's built-in index…")
            .setNegativeButton("Close",(d,w)->{}).create();
        searchDialog.show();
        final AlertDialog progress=searchDialog;
        worker.execute(()->{
            try{
                byte[][] results;
                synchronized(archiveLock){
                    if(handle==0)throw new IOException("Book is closed");
                    results=ZimArchive.search(handle,ZimArchive.encode(query),30);
                }
                if(results==null||results.length<1||(results.length-1)%2!=0)throw new IOException("Invalid search results");
                final String mode=ZimArchive.decode(results[0]);
                final String[] titles=new String[(results.length-1)/2],paths=new String[titles.length];
                for(int i=0;i<titles.length;i++){paths[i]=ZimArchive.decode(results[1+i*2]);titles[i]=ZimArchive.decode(results[2+i*2]);}
                runOnUiThread(()->{
                    boolean show=!closed&&viewer==source&&progress.isShowing();
                    searching=false;if(progress.isShowing())progress.dismiss();searchDialog=null;
                    if(!show)return;
                    AlertDialog.Builder result=new AlertDialog.Builder(this).setTitle(mode+" · "+titles.length+" results").setNegativeButton("Close",null);
                    if(titles.length==0)result.setMessage("Title index unavailable".equals(mode)?"This archive does not provide a usable search index.":"No matching articles. Try a shorter phrase.");
                    else result.setItems(titles,(d,i)->openSearchResult(source,paths[i]));
                    result.show();
                });
            }catch(Exception e){
                runOnUiThread(()->{
                    boolean show=!closed&&viewer==source&&progress.isShowing();
                    searching=false;if(progress.isShowing())progress.dismiss();searchDialog=null;
                    if(show)new AlertDialog.Builder(this).setTitle("Search unavailable").setMessage(e.getMessage()).setPositiveButton("OK",null).show();
                });
            }
        });
    }
    private void openSearchResult(WebView source,String selected){
        if(closed||viewer!=source)return;
        worker.execute(()->{
            try{
                Uri next;
                synchronized(archiveLock){if(handle==0)return;next=address(ZimArchive.decode(ZimArchive.canonical(handle,ZimArchive.encode(selected))));}
                runOnUiThread(()->{if(!closed&&viewer==source&&allowed(next))source.loadUrl(next.toString());});
            }catch(Exception e){runOnUiThread(()->{if(!closed)Toast.makeText(this,"Article unavailable",Toast.LENGTH_SHORT).show();});}
        });
    }
    private void showReader(String title,String initial){
        shell(title.replaceFirst("(?i)\\.zim$",""));bar.addView(button("Library",this::showLibrary));bar.addView(button("Search",this::openSearch));bar.addView(button("‹",()->{if(!searching&&viewer!=null&&viewer.canGoBack())viewer.goBack();}));
        status.setVisibility(View.GONE);
        viewer=new WebView(this);
        viewer.setBackgroundColor(0xff101a14);
        WebSettings s=viewer.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        // This separate WebView deliberately exposes NO JavascriptInterface. Every HTTP(S) request is served or denied by serve().
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);
        viewer.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){return serve(req);}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                if(!allowed(req.getUrl())||!req.isForMainFrame()){if(req.isForMainFrame())Toast.makeText(KiwixActivity.this,"External links are disabled offline",Toast.LENGTH_SHORT).show();return true;}
                final Uri requested=req.getUrl();
                worker.execute(()->{
                    try{
                        Uri canonical;
                        synchronized(archiveLock){if(!allowed(requested)||handle==0)return;canonical=address(ZimArchive.decode(ZimArchive.canonical(handle,ZimArchive.encode(path(requested)))));}
                        if(requested.getEncodedQuery()!=null)canonical=canonical.buildUpon().encodedQuery(requested.getEncodedQuery()).build();
                        if(requested.getFragment()!=null)canonical=canonical.buildUpon().fragment(requested.getFragment()).build();
                        String next=canonical.toString();runOnUiThread(()->{if(!closed&&viewer==v&&allowed(Uri.parse(next)))v.loadUrl(next);});
                    }catch(Exception e){runOnUiThread(()->Toast.makeText(KiwixActivity.this,"Article not found in this book",Toast.LENGTH_SHORT).show());}
                });return true;
            }
            @Override public void onPageFinished(WebView v,String url){
                try{Uri u=Uri.parse(url);synchronized(archiveLock){if(allowed(u)&&currentId!=null)positions.edit().putString(currentId,path(u)).apply();}}catch(Exception ignored){}
            }
        });
        viewer.setDownloadListener((url,agent,disposition,mime,length)->Toast.makeText(this,"Archive downloads are disabled in this preview",Toast.LENGTH_SHORT).show());
        root.addView(viewer,new LinearLayout.LayoutParams(-1,0,1));viewer.loadUrl(address(initial).toString());
    }
    @Override public void onBackPressed(){if(searching)return;if(viewer!=null){if(viewer.canGoBack())viewer.goBack();else showLibrary();}else super.onBackPressed();}
    @Override protected void onDestroy(){
        closed=true;if(searchDialog!=null){searchDialog.dismiss();searchDialog=null;}if(viewer!=null){viewer.stopLoading();viewer.destroy();viewer=null;}
        worker.execute(()->{synchronized(archiveLock){releaseLocked();}});worker.shutdown();super.onDestroy();
    }
}
