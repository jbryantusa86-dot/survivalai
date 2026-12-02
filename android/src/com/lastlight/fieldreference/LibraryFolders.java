package com.lastlight.fieldreference;

import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.net.Uri;
import android.provider.DocumentsContract;

/** Explicit per-library SAF folders; no broad storage permission or file copying. */
final class LibraryFolders {
    static final String REFERENCE="reference", PDF="pdf", MAP="map", ZIM="zim";
    private static final String PREFS="library-folders-v1";
    static Uri saved(Context c,String key){
        String raw=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString(key,null);
        if(raw==null)return null;
        try{
            Uri uri=Uri.parse(raw);
            for(UriPermission p:c.getContentResolver().getPersistedUriPermissions())
                if(p.isReadPermission()&&p.getUri().equals(uri)&&DocumentsContract.isTreeUri(uri))return uri;
        }catch(Exception ignored){}
        return null;
    }
    static void remember(Context c,String key,Uri uri){
        if(uri==null||!DocumentsContract.isTreeUri(uri))throw new IllegalArgumentException("Choose a folder");
        c.getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(!c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString(key,uri.toString()).commit())
            throw new IllegalStateException("Could not remember folder");
    }
    static void initial(Context c,Intent intent,String key){
        Uri uri=saved(c,key);if(uri==null)return;
        try{intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI,DocumentsContract.buildDocumentUriUsingTree(uri,DocumentsContract.getTreeDocumentId(uri)));}catch(Exception ignored){}
    }
}
