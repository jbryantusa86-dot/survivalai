package com.lastlight.fieldreference;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Restricted JNI boundary. Access only through the dedicated Kiwix activity. */
final class ZimArchive {
    static final boolean AVAILABLE;
    static {
        boolean loaded=false;
        try { System.loadLibrary("lastlight_zim"); loaded=true; }
        catch (UnsatisfiedLinkError | SecurityException ignored) {}
        AVAILABLE=loaded;
    }
    static native long open(int fd,long offset,long size) throws IOException;
    static native void close(long handle);
    static native byte[] main(long handle) throws IOException;
    static native byte[] title(long handle);
    static native byte[] canonical(long handle,byte[] path) throws IOException;
    // MIME type and complete entry bytes, capped by the native implementation.
    static native byte[][] read(long handle,byte[] path) throws IOException;
    // First element is the search mode, then alternating path/title pairs.
    static native byte[][] search(long handle,byte[] query,int limit) throws IOException;
    static native byte[][] listPdfs(long handle) throws IOException;
    static native long pdfSize(long handle,byte[] path) throws IOException;
    static native byte[] pdfRange(long handle,byte[] path,long offset,int count) throws IOException;
    static byte[] encode(String s){return s.getBytes(StandardCharsets.UTF_8);}
    static String decode(byte[] b){return new String(b,StandardCharsets.UTF_8);}
}
