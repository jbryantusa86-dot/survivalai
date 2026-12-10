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
    private SharedPreferences books, positions, readerPrefs;
    private final LinkedHashMap<String,Opened> warmBooks=new LinkedHashMap<>(4,0.75f,true);
    private static final int MAX_WARM_BOOKS=2;
    private LinearLayout readerControls;
    private LinearLayout readerFrame;
    private Button restoreControls;
    private boolean fullScreen=false;
    private volatile boolean darkReading=false,nightReading=false;
    private int bgColor(){return nightReading?0xff110000:BG;}
    private int textColor(){return nightReading?0xffff6868:FG;}
    private int accentColor(){return nightReading?0xffff5555:GOLD;}
    private String homePath;
    private boolean resetHomeScroll=false;
    private int navigationGeneration=0;
    private final ReaderHistory readerHistory=new ReaderHistory();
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
        readerPrefs=getSharedPreferences("zim-reader-options",MODE_PRIVATE);
        String mode=getIntent().getStringExtra("display-mode");
        nightReading="mode-nv".equals(mode);
        darkReading=nightReading||"mode-hc".equals(mode)||(mode!=null?! "mode-day".equals(mode):readerPrefs.getBoolean("dark-reading",false));
        showLibrary();
        String requested=getIntent().getStringExtra("open-id");
        if(requested!=null&&requested.matches("[a-f0-9-]{36}")&&record(requested)!=null)openBook(requested);
        else if(getIntent().getBooleanExtra("change-folder",false))chooseFolder();
        else if(getIntent().getBooleanExtra("scan-folder",false))pickFolder();
        else if(getIntent().hasExtra("reference-folder")&&ZimArchive.AVAILABLE){
            Uri folder=Uri.parse(getIntent().getStringExtra("reference-folder"));
            boolean granted=false;for(android.content.UriPermission p:getContentResolver().getPersistedUriPermissions())if(p.isReadPermission()&&p.getUri().equals(folder)){granted=true;break;}
            if(granted)importZims(folder,new ArrayList<Uri>());else tell("Select the reference folder again.");
        }
    }
    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView label(String s,int size){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(textColor());t.setPadding(dp(12),dp(8),dp(12),dp(8));return t;
    }
    private Button button(String s,Runnable action){
        Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(accentColor());if(nightReading)b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff300707));b.setOnClickListener(v->action.run());return b;
    }
    private void shell(String title){
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(bgColor());
        bar=new LinearLayout(this);bar.setGravity(android.view.Gravity.CENTER_VERTICAL);
        heading=label(title,18);heading.setSingleLine(true);heading.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.addView(heading,new LinearLayout.LayoutParams(0,dp(52),1));
        root.addView(bar);status=label("",13);root.addView(status);setContentView(root);
    }
    private void tell(String msg){if(!closed&&status!=null)status.setText(msg);}
    private void showLibrary(){
        if(closed||searching)return;
        navigationGeneration++;readerHistory.reset(null);
        if(viewer!=null){setReadingFullScreen(false);WebView old=viewer;viewer=null;old.stopLoading();if(readerFrame!=null)readerFrame.removeView(old);old.destroy();}
        synchronized(archiveLock){deactivateLocked();}
        shell("Kiwix Library");
        bar.addView(button("Back",this::finish));
        LinearLayout add=new LinearLayout(this);
        add.addView(button("+ Add Books",this::pick),new LinearLayout.LayoutParams(0,-2,1));
        add.addView(button("Scan ZIM Folder",this::pickFolder),new LinearLayout.LayoutParams(0,-2,1));
        root.addView(add);
        root.addView(button("Change Kiwix Folder",this::chooseFolder));
        root.addView(button("Clean Up Book Links",this::checkLinks));
        ScrollView sc=new ScrollView(this);list=new LinearLayout(this);list.setOrientation(LinearLayout.VERTICAL);sc.addView(list);root.addView(sc,new LinearLayout.LayoutParams(-1,0,1));
        if(!ZimArchive.AVAILABLE){tell("Native Kiwix engine not included in this build.");return;}
        refresh();
    }
    // Check actual readable descriptors off the UI thread. Never delete a file or
    // revoke a shared grant. Only remove records after an explicit confirmation.
    private void checkLinks(){
        if(loading||closed||viewer!=null)return;
        loading=true;tell("Checking linked files…");
        worker.execute(()->{
            ArrayList<String> bad=new ArrayList<>(),duplicates=new ArrayList<>();
            HashMap<String,String> seen=new HashMap<>();
            ArrayList<String> ids=new ArrayList<>(books.getAll().keySet());
            // Keep a readable link with a saved reading position in preference to another.
            ids.sort(Comparator.comparing((String id)->!positions.contains(id)).thenComparing(id->id));
            for(String id:ids){
                if(closed)break;
                JSONObject r=record(id);if(r==null)continue;
                try(AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(Uri.parse(r.getString("uri")),"r")){
                    if(fd==null||fd.getLength()<=0)throw new IOException("Unavailable");
                    String key=identity(Uri.parse(r.getString("uri")));
                    if(seen.putIfAbsent(key,id)!=null)duplicates.add(id);
                }catch(Exception e){bad.add(id);}
            }
            runOnUiThread(()->{
                if(closed)return;loading=false;
                if(bad.isEmpty()&&duplicates.isEmpty()){tell("All links accessible; no duplicate links to the same file.");return;}
                ArrayList<String> removeIds=new ArrayList<>(bad);removeIds.addAll(duplicates);
                new AlertDialog.Builder(this).setTitle("Clean up book links")
                    .setMessage(bad.size()+" unavailable link(s) and "+duplicates.size()+" duplicate link(s) to the same file. Remove these links from Last Light? Original ZIM files and folder permissions will not be changed. Files on disconnected storage may need to be linked again later.")
                    .setNegativeButton("Keep links",(d,w)->tell("Library unchanged"))
                    .setPositiveButton("Remove links",(d,w)->{
                        if(loading||closed)return;
                        SharedPreferences.Editor edit=books.edit();
                        for(String id:removeIds)edit.remove(id);
                        if(!edit.commit()){tell("Could not save cleanup");return;}
                        synchronized(archiveLock){for(String id:removeIds)discardWarmLocked(id);}
                        // Keep reading positions and grants in case the original is relinked.
                        refresh();tell(removeIds.size()+" links removed · Original files unchanged");
                    }).show();
            });
        });
    }
    private JSONObject record(String id){
        try{return new JSONObject(books.getString(id,""));}catch(Exception e){return null;}
    }
    private void refresh(){
        list.removeAllViews();
        ArrayList<String> ids=new ArrayList<>(books.getAll().keySet());Collections.sort(ids,Comparator.comparing(id->{JSONObject r=record(id);return r==null?"":bookTitle(r).toLowerCase(Locale.ROOT);}));
        int count=0;
        HashMap<String,Integer> editions=new HashMap<>();
        for(String id:ids){JSONObject r=record(id);if(r!=null){String key=r.optString("name").toLowerCase(Locale.ROOT)+"|"+r.optLong("size");editions.put(key,editions.getOrDefault(key,0)+1);}}
        for(String id:ids){
            JSONObject r=record(id);if(r==null)continue;count++;
            LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.VERTICAL);row.setPadding(dp(8),dp(8),dp(8),dp(8));row.setBackgroundColor(nightReading?0xff240505:0xff19271d);
            TextView title=label(bookTitle(r),18);title.setTypeface(null,android.graphics.Typeface.BOLD);row.addView(title);
            title.setOnClickListener(view->openBook(id));
            long size=r.optLong("size");
            row.addView(label((size>=1000000000L?String.format(Locale.US,"%.2f GB",size/1000000000.0):String.format(Locale.US,"%.1f MB",size/1000000.0))+" · Linked original"+(editions.getOrDefault(r.optString("name").toLowerCase(Locale.ROOT)+"|"+size,0)>1?" · Possible duplicate edition":""),12));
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
        Uri saved=LibraryFolders.saved(this,LibraryFolders.ZIM);
        if(saved!=null){importZims(saved,new ArrayList<Uri>());return;}
        chooseFolder();
    }
    private void chooseFolder(){
        if(loading||!ZimArchive.AVAILABLE)return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        LibraryFolders.initial(this,i,LibraryFolders.ZIM);
        try{startActivityForResult(i,PICK_FOLDER);}catch(Exception e){tell("Folder picker unavailable");}
    }
    private void pick(){
        if(loading||!ZimArchive.AVAILABLE)return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        LibraryFolders.initial(this,i,LibraryFolders.ZIM);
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
        if(!fresh&&skipKnown){JSONObject previous=record(id);try(AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(Uri.parse(previous.getString("uri")),"r")){if(fd!=null)return false;}catch(Exception ignored){}}
        Opened o=inspect(uri);
        ZimArchive.close(o.h);
        if(tree==null)getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(id==null)id=UUID.randomUUID().toString();
        JSONObject r=new JSONObject();
        r.put("uri",uri.toString());r.put("name",name);r.put("size",o.size);
        if(!o.title.trim().isEmpty())r.put("title",o.title.trim());
        if(tree!=null)r.put("tree",tree.toString());
        if(!books.edit().putString(id,r.toString()).commit())throw new IOException("Could not save library");
        synchronized(archiveLock){discardWarmLocked(id);}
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
        if(folder!=null)try{LibraryFolders.remember(this,LibraryFolders.ZIM,folder);}catch(Exception e){tell("Cannot save Kiwix folder access");return;}
        importZims(folder,files);
    }
    private void importZims(final Uri folder,final ArrayList<Uri> files){
        if(loading||closed||(folder==null&&files.isEmpty()))return;
        loading=true;tell(folder==null?"Checking books…":"Scanning selected folder…");
        worker.execute(()->{
            int added=0,known=0,failed=0;String error="";
            boolean limited=false;
            try{
                if(folder!=null){
                    ArrayDeque<String> dirs=new ArrayDeque<>();HashSet<String> visited=new HashSet<>();
                    dirs.add(DocumentsContract.getTreeDocumentId(folder));int seen=0;
                    String[] columns={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE};
                    while(!dirs.isEmpty()&&!closed){
                        String dir=dirs.removeFirst();if(!visited.add(dir))continue;
                        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(folder,dir);
                        try(Cursor c=getContentResolver().query(children,columns,null,null,null)){
                            if(c==null)throw new IOException("Cannot list selected folder");
                            while(c.moveToNext()){
                                if(seen++>=MAX_SCAN_DOCUMENTS){limited=true;break;}
                                String doc=c.getString(0),name=c.getString(1),mime=c.getString(2);
                                if(DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)){if(doc!=null&&!visited.contains(doc))dirs.addLast(doc);}
                                else if(doc!=null&&name!=null&&name.toLowerCase(Locale.ROOT).endsWith(".zim"))files.add(DocumentsContract.buildDocumentUriUsingTree(folder,doc));
                            }
                        }
                        if(limited)break;
                    }
                }
                for(Uri uri:files){
                    if(closed)break;
                    try{if(link(uri,folder,folder!=null))added++;else known++;}
                    catch(Exception e){failed++;if(error.isEmpty())error=e.getMessage()==null?"Archive unavailable":e.getMessage();}
                }
            }catch(Exception e){failed++;error=e.getMessage()==null?"Folder unavailable":e.getMessage();}
            final String msg=added+" added · "+known+" already linked"+(failed>0?" · "+failed+" failed: "+error:"")+(limited?" · Folder and subfolder scan limited to 500 entries":"")+(files.isEmpty()&&failed==0?" · No ZIM files found":"");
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
                    synchronized(archiveLock){discardWarmLocked(id);}
                    // A tree permission can serve several books; do not release it when removing one link.
                    if(!r.has("tree"))try{getContentResolver().releasePersistableUriPermission(Uri.parse(r.optString("uri")),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
                }
                refresh();
            }).show();
    }
    // Handles remain owned by this activity only; no background service, file copy or disk cache.
    private void deactivateLocked(){handle=0;currentId=null;host=null;homePath=null;}
    private void discardWarmLocked(String id){
        Opened old=warmBooks.remove(id);
        if(old!=null){if(old.h==handle)deactivateLocked();ZimArchive.close(old.h);}
    }
    private void trimWarmLocked(int limit){
        Iterator<Map.Entry<String,Opened>> it=warmBooks.entrySet().iterator();
        while(warmBooks.size()>limit&&it.hasNext()){
            Map.Entry<String,Opened> item=it.next();
            if(item.getValue().h==handle)continue;
            ZimArchive.close(item.getValue().h);it.remove();
        }
    }
    private void releaseLocked(){
        deactivateLocked();
        for(Opened old:warmBooks.values())ZimArchive.close(old.h);
        warmBooks.clear();
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(level>=android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW&&!closed){
            worker.execute(()->{synchronized(archiveLock){trimWarmLocked(handle==0?0:1);}});
        }
    }
    private void openBook(String id){
        if(loading||closed)return;JSONObject r=record(id);if(r==null)return;
        final String requestedPath=getIntent().getStringExtra("open-path");getIntent().removeExtra("open-path");
        loading=true;tell("Opening original archive…");
        worker.execute(()->{
            try{
                Opened cached;
                synchronized(archiveLock){cached=warmBooks.get(id);}
                Opened o=cached!=null?cached:inspect(Uri.parse(r.getString("uri")));
                String start=o.main, saved=positions.getString(id,"");
                if(!saved.isEmpty()){try{start=ZimArchive.decode(ZimArchive.canonical(o.h,ZimArchive.encode(saved)));}catch(Exception ignored){}}
                if(requestedPath!=null){try{start=ZimArchive.decode(ZimArchive.canonical(o.h,ZimArchive.encode(requestedPath)));}catch(Exception ignored){}}
                synchronized(archiveLock){
                    if(closed){if(cached==null)ZimArchive.close(o.h);return;}
                    deactivateLocked();warmBooks.put(id,o);handle=o.h;currentId=id;host="zim-"+id+".reference.local";homePath=o.main;
                    trimWarmLocked(MAX_WARM_BOOKS);
                }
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
                byte[] body=mime.equals("text/html")&&req.isForMainFrame()?themedHtml(entry[1]):entry[1];
                return new WebResourceResponse(mime,(mime.startsWith("text/")||mime.equals("application/javascript")||mime.endsWith("json")||mime.endsWith("xml"))?"UTF-8":null,200,"OK",h,new ByteArrayInputStream(body));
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
        final int generation=++navigationGeneration;resetHomeScroll=false;
        worker.execute(()->{
            try{
                Uri next;
                synchronized(archiveLock){if(handle==0)return;next=address(ZimArchive.decode(ZimArchive.canonical(handle,ZimArchive.encode(selected))));}
                runOnUiThread(()->{if(!closed&&viewer==source&&generation==navigationGeneration&&allowed(next)){readerHistory.visit(next.toString(),true);source.loadUrl(next.toString());}});
            }catch(Exception e){runOnUiThread(()->{if(!closed)Toast.makeText(this,"Article unavailable",Toast.LENGTH_SHORT).show();});}
        });
    }
    private void goBookHome(){
        if(searching||viewer==null)return;
        Uri home;
        synchronized(archiveLock){if(handle==0||homePath==null)return;home=address(homePath);}
        navigationGeneration++;
        resetHomeScroll=true;
        viewer.stopLoading();
        viewer.scrollTo(0,0);
        viewer.evaluateJavascript("window.scrollTo(0,0)",null);
        if(home.toString().equals(viewer.getUrl()))viewer.reload();
        else {readerHistory.visit(home.toString(),true);viewer.loadUrl(home.toString());}
        Toast.makeText(this,"Book home",Toast.LENGTH_SHORT).show();
    }
    private void setReadingFullScreen(boolean enable){
        fullScreen=enable;
        if(bar!=null)bar.setVisibility(enable?View.GONE:View.VISIBLE);
        if(readerControls!=null)readerControls.setVisibility(enable?View.GONE:View.VISIBLE);
        if(restoreControls!=null)restoreControls.setVisibility(enable?View.VISIBLE:View.GONE);
        View decor=getWindow().getDecorView();
        if(android.os.Build.VERSION.SDK_INT>=30){
            android.view.WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null){
                controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if(enable)controller.hide(android.view.WindowInsets.Type.systemBars());else controller.show(android.view.WindowInsets.Type.systemBars());
            }
        }else decor.setSystemUiVisibility(enable?(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY):0);
        if(viewer!=null)applyReadingTheme(viewer);
    }
    private String readingCss(boolean dark){
        String bg=dark?"#14191c":"#ffffff",fg=dark?"#e7e8e9":"#202428";
        String panel=dark?"#242b30":"#f3f5f7",border=dark?"#65717a":"#c7cdd2";
        String link=dark?"#8bbdff":"#0645ad",visited=dark?"#c1a9f5":"#663399";
        // Explicit page colors, including common MediaWiki wrappers. Avoid inversion of photographs or medical diagrams.
        return "html:root,html,body{color-scheme:"+(dark?"dark":"light")+"!important;background:"+bg+"!important;background-image:none!important;color:"+fg+"!important;}"+
            "html{min-height:100%!important;}body{min-height:100vh!important;}"+
            ":root{--background-color-base:"+bg+"!important;--background-color-neutral:"+panel+"!important;--color-base:"+fg+"!important;--color-progressive:"+link+"!important;}"+
            "#content,#bodyContent,#mw-content-text,#mw-page-base,#mw-head-base,.mw-parser-output,.mw-body,.mw-body-content,.mw-page-container,.mw-page-container-inner,.mw-content-container,.mw-content-ltr,.vector-body,.vector-page-container,.vector-body-before-content,main,article{background-color:"+bg+"!important;color:"+fg+"!important;}"+
            "a,a:link,a *{color:"+link+"!important;}a:visited,a:visited *{color:"+visited+"!important;}"+
            "input,textarea,select{background-color:"+panel+"!important;color:"+fg+"!important;border-color:"+border+"!important;}"+
            "h1,h2,h3,h4,h5,h6,p,li,dt,dd{color:"+fg+"!important;}"+
            "table.infobox,table.wikitable,.navbox,.thumbinner{background-color:"+panel+"!important;color:"+fg+"!important;}"+
            // Common offline catalogue card components must not keep white
            // backgrounds under the forced light text of dark reading mode.
            (dark?".card,.card-body,.card-header,.card-footer,.card-title,.card-text,.list-group-item{background-color:"+panel+"!important;color:"+fg+"!important;border-color:"+border+"!important;}.ll-reader-light-ink{color:#202428!important;}":"")+
            (nightReading?"body{filter:url(#ll-reader-night)!important;}":"");
    }
    private byte[] themedHtml(byte[] body){
        String html=new String(body,StandardCharsets.UTF_8);
        String style="<style id=\"ll-native-reading-theme\">"+readingCss(darkReading)+"</style>";
        java.util.regex.Matcher head=java.util.regex.Pattern.compile("(?i)</head\\s*>").matcher(html);
        if(head.find())html=html.substring(0,head.start())+style+html.substring(head.start());
        else{
            java.util.regex.Matcher bodyTag=java.util.regex.Pattern.compile("(?i)<body\\b[^>]*>").matcher(html);
            if(bodyTag.find())html=html.substring(0,bodyTag.end())+style+html.substring(bodyTag.end());
            else html=style+html;
        }
        return html.getBytes(StandardCharsets.UTF_8);
    }
    private void applyReadingTheme(WebView web){
        if(web!=viewer||closed)return;
        int pageColor=nightReading?0xff110000:(darkReading?0xff14191c:Color.WHITE);
        web.setBackgroundColor(pageColor);
        if(readerFrame!=null)readerFrame.setBackgroundColor(pageColor);
        String script="(function(){var s=document.getElementById('ll-native-reading-theme');if(!s){s=document.createElement('style');s.id='ll-native-reading-theme';}s.textContent="+
            JSONObject.quote(readingCss(darkReading))+";(document.head||document.documentElement).appendChild(s);"+"var ns='http://www.w3.org/2000/svg';if(!document.getElementById('ll-reader-night')){var svg=document.createElementNS(ns,'svg');svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';var f=document.createElementNS(ns,'filter');f.id='ll-reader-night';f.setAttribute('color-interpolation-filters','sRGB');var m=document.createElementNS(ns,'feColorMatrix');m.setAttribute('type','matrix');m.setAttribute('values','0.32 0.54 0.14 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0');f.appendChild(m);svg.appendChild(f);(document.body||document.documentElement).appendChild(svg);}var dark="+darkReading+";function contrast(){var items=document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,a,li,small,strong,div,td,th,label');for(var i=0;i<Math.min(items.length,6000);i++){var el=items[i];el.classList.remove('ll-reader-light-ink');if(!dark||!Array.from(el.childNodes).some(function(n){return n.nodeType===3&&n.textContent.trim();}))continue;var p=el;while(p){var v=getComputedStyle(p).backgroundColor.match(/[\\\\d.]+/g);if(v&&v.length>=3&&(v.length<4||Number(v[3])>=0.9)){if(.2126*Number(v[0])+.7152*Number(v[1])+.0722*Number(v[2])>170)el.classList.add('ll-reader-light-ink');break;}p=p.parentElement;}}}contrast();setTimeout(contrast,300);setTimeout(contrast,1200);"+"})()";
        web.evaluateJavascript(script,null);
    }
    private void setReadingTheme(boolean dark){
        nightReading=false;darkReading=dark;
        readerPrefs.edit().putBoolean("dark-reading",dark).apply();
        if(viewer!=null)applyReadingTheme(viewer);
        Toast.makeText(this,dark?"Dark reading mode":"Light reading mode",Toast.LENGTH_SHORT).show();
    }
    private void launchEmbeddedPdf(String id,String entry){
        if(closed||id==null||entry==null||entry.isEmpty()||entry.length()>4096)return;
        startActivity(new Intent(this,EmbeddedPdfActivity.class).putExtra("zim-id",id).putExtra("zim-entry",entry).putExtra("reader-theme",nightReading?"night":darkReading?"dark":"original"));
    }
    private void showEmbeddedPdfs(){
        if(closed||viewer==null)return;final String id; synchronized(archiveLock){id=currentId;}if(id==null)return;
        worker.execute(()->{try{byte[][] rows;synchronized(archiveLock){if(handle==0||!id.equals(currentId))return;rows=ZimArchive.listPdfs(handle);}if(rows==null||rows.length<1||(rows.length-1)%3!=0)throw new IOException("Invalid catalogue");
            String status=ZimArchive.decode(rows[0]);String[] entries=new String[(rows.length-1)/3],labels=new String[entries.length];for(int n=0;n<entries.length;n++){entries[n]=ZimArchive.decode(rows[1+n*3]);String name=ZimArchive.decode(rows[2+n*3]);labels[n]=name.isEmpty()?entries[n]:name;}
            runOnUiThread(()->{if(closed||!id.equals(currentId))return;AlertDialog.Builder dialog=new AlertDialog.Builder(this).setTitle("PDFs in this book").setNegativeButton("Close",null);if(entries.length==0)dialog.setMessage("Complete".equals(status)?"No embedded PDFs found":status);else dialog.setItems(labels,(d,which)->launchEmbeddedPdf(id,entries[which]));dialog.show();});
        }catch(Exception e){runOnUiThread(()->{if(!closed)Toast.makeText(this,"PDF catalogue unavailable",Toast.LENGTH_SHORT).show();});}});
    }
    private void readerMenu(View anchor){
        PopupMenu menu=new PopupMenu(this,anchor);
        menu.getMenu().add(0,1,0,"Full screen");
        menu.getMenu().add(1,2,1,"Light reading mode").setCheckable(true).setChecked(!darkReading);
        menu.getMenu().add(1,4,2,"Dark reading mode").setCheckable(true).setChecked(darkReading&&!nightReading);
        menu.getMenu().add(1,6,5,"Red night reading").setCheckable(true).setChecked(nightReading);
        menu.getMenu().setGroupCheckable(1,true,true);
        menu.getMenu().add(0,3,3,"Reload article");
        menu.getMenu().add(0,5,4,"PDFs in this book");
        menu.setOnMenuItemClickListener(item->{
            if(item.getItemId()==1)setReadingFullScreen(true);
            else if(item.getItemId()==2)setReadingTheme(false);
            else if(item.getItemId()==4)setReadingTheme(true);
            else if(item.getItemId()==3&&viewer!=null)viewer.reload();
            else if(item.getItemId()==5)showEmbeddedPdfs();
            else if(item.getItemId()==6){nightReading=true;darkReading=true;applyReadingTheme(viewer);}
            return true;
        });
        menu.show();
    }
    private Button readerButton(String text,String description,Runnable action){
        Button b=button(text,action);b.setTextSize(12);b.setMinWidth(0);b.setMinimumWidth(0);b.setMinHeight(0);b.setMinimumHeight(0);
        b.setPadding(dp(3),0,dp(3),0);b.setContentDescription(description);
        android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();
        bg.setColor(nightReading?0xff300707:0xff233329);bg.setCornerRadius(dp(5));bg.setStroke(dp(1),nightReading?0xff783030:0xff405145);
        b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x44c9a94e),bg,null));
        return b;
    }
    private void control(String text,String description,Runnable action){
        Button b=readerButton(text,description,action);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(48),1);lp.setMargins(dp(2),dp(2),dp(2),dp(2));
        readerControls.addView(b,lp);
    }
    private void showReader(String title,String initial){
        shell(title.replaceFirst("(?i)\\.zim$",""));
        heading.setSingleLine(true);heading.setTextSize(14);heading.setPadding(dp(12),0,dp(12),0);heading.setGravity(android.view.Gravity.CENTER_VERTICAL);
        bar.setLayoutParams(new LinearLayout.LayoutParams(-1,dp(32)));
        heading.setLayoutParams(new LinearLayout.LayoutParams(0,-1,1));
        status.setVisibility(View.GONE);
        readerControls=new LinearLayout(this);readerControls.setPadding(dp(4),0,dp(4),dp(4));
        control("← Back","Back to previous article or library",this::readerBack);
        control("Library","Return to library",this::showLibrary);
        control("Home","Book home page",this::goBookHome);
        control("Search","Search this book",this::openSearch);
        Button more=readerButton("⋮","Reading options",()->{});more.setTextSize(20);more.setOnClickListener(this::readerMenu);
        LinearLayout.LayoutParams moreLp=new LinearLayout.LayoutParams(dp(48),dp(48));moreLp.setMargins(dp(2),dp(2),dp(2),dp(2));readerControls.addView(more,moreLp);
        root.addView(readerControls);
        resetHomeScroll=false;navigationGeneration++;
        viewer=new WebView(new android.view.ContextThemeWrapper(this,android.R.style.Theme_Material_Light_NoActionBar));
        viewer.setBackgroundColor(nightReading?0xff110000:(darkReading?0xff14191c:Color.WHITE));
        WebSettings s=viewer.getSettings();
        if(android.os.Build.VERSION.SDK_INT>=33)s.setAlgorithmicDarkeningAllowed(false);
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        // This separate WebView deliberately exposes NO JavascriptInterface. Every HTTP(S) request is served or denied by serve().
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);
        viewer.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){return serve(req);}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                if(!allowed(req.getUrl())||!req.isForMainFrame()){if(req.isForMainFrame()&&req.hasGesture())MainActivity.openExternal(KiwixActivity.this,req.getUrl());return true;}
                final Uri requested=req.getUrl();
                final boolean userNavigation=req.hasGesture()&&!req.isRedirect();
                final int generation=++navigationGeneration;resetHomeScroll=false;
                worker.execute(()->{
                    try{
                        Uri canonical;String pdfEntry=null,pdfId=null;
                        synchronized(archiveLock){if(!allowed(requested)||handle==0)return;String resolved=ZimArchive.decode(ZimArchive.canonical(handle,ZimArchive.encode(path(requested))));canonical=address(resolved);if(resolved.toLowerCase(Locale.ROOT).endsWith(".pdf")){ZimArchive.pdfSize(handle,ZimArchive.encode(resolved));pdfEntry=resolved;pdfId=currentId;}}
                        if(pdfEntry!=null){final String id=pdfId,entry=pdfEntry;runOnUiThread(()->{if(!closed&&viewer==v&&generation==navigationGeneration&&id.equals(currentId))launchEmbeddedPdf(id,entry);});return;}
                        if(requested.getEncodedQuery()!=null)canonical=canonical.buildUpon().encodedQuery(requested.getEncodedQuery()).build();
                        if(requested.getFragment()!=null)canonical=canonical.buildUpon().fragment(requested.getFragment()).build();
                        String next=canonical.toString();runOnUiThread(()->{if(!closed&&viewer==v&&generation==navigationGeneration&&allowed(Uri.parse(next))){readerHistory.visit(next,userNavigation);v.loadUrl(next);}});
                    }catch(Exception e){runOnUiThread(()->Toast.makeText(KiwixActivity.this,"Article not found in this book",Toast.LENGTH_SHORT).show());}
                });return true;
            }
            @Override public void onPageFinished(WebView v,String url){
                if(v!=viewer||closed)return;
                try{Uri u=Uri.parse(url);synchronized(archiveLock){if(allowed(u)&&currentId!=null)positions.edit().putString(currentId,path(u)).apply();}}catch(Exception ignored){}
                if(allowed(Uri.parse(url))){
                    applyReadingTheme(v);
                    if(resetHomeScroll){
                        Uri expected;
                        synchronized(archiveLock){expected=homePath==null?null:address(homePath);}
                        if(expected!=null&&expected.toString().equals(url)){resetHomeScroll=false;v.scrollTo(0,0);v.evaluateJavascript("window.scrollTo(0,0)",null);}
                    }
                }
            }
        });
        viewer.setDownloadListener((url,agent,disposition,mime,length)->Toast.makeText(this,"Archive downloads are disabled in this preview",Toast.LENGTH_SHORT).show());
        readerFrame=new LinearLayout(this);readerFrame.setOrientation(LinearLayout.VERTICAL);
        readerFrame.setBackgroundColor(nightReading?0xff110000:(darkReading?0xff14191c:Color.WHITE));
        readerFrame.addView(viewer,new LinearLayout.LayoutParams(-1,0,1));
        restoreControls=readerButton("Exit full screen","Restore reader navigation",()->setReadingFullScreen(false));
        // A dedicated footer, never an overlay: it cannot cover an article or link.
        readerFrame.addView(restoreControls,new LinearLayout.LayoutParams(-1,dp(48)));restoreControls.setVisibility(View.GONE);
        root.addView(readerFrame,new LinearLayout.LayoutParams(-1,0,1));
        String first=address(initial).toString();readerHistory.reset(first);viewer.loadUrl(first);
    }
    private void readerBack(){
        if(closed)return;
        if(searching){
            if(searchDialog!=null&&searchDialog.isShowing())searchDialog.dismiss();
            // The archive operation may still be completing. Do not block the
            // reader on a second synchronous archive-lock acquisition.
            return;
        }
        if(fullScreen){setReadingFullScreen(false);return;}
        WebView current=viewer;
        if(current==null){finish();return;}
        navigationGeneration++;resetHomeScroll=false;
        current.stopLoading();
        // Explicit article history ignores automatic archive redirects and
        // reloads, so the first page always has a usable way out.
        String previous=readerHistory.back();
        if(previous!=null&&allowed(Uri.parse(previous))){
            current.loadUrl(previous);return;
        }
        showLibrary();
    }
    @Override public void onBackPressed(){if(viewer!=null||searching||fullScreen)readerBack();else super.onBackPressed();}
    @Override protected void onDestroy(){
        closed=true;if(searchDialog!=null){searchDialog.dismiss();searchDialog=null;}if(viewer!=null){viewer.stopLoading();viewer.destroy();viewer=null;}
        worker.execute(()->{synchronized(archiveLock){releaseLocked();}});worker.shutdown();super.onDestroy();
    }
}
