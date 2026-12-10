package com.lastlight.fieldreference;
import java.util.ArrayDeque;

/** UI-thread-only history of explicit article navigation, independent of WebView redirect history. */
final class ReaderHistory {
    private static final int MAX=128;
    private final ArrayDeque<String> previous=new ArrayDeque<>();
    private String current;
    void reset(String initial){previous.clear();current=initial;}
    void visit(String next,boolean userNavigation){
        if(next==null||next.equals(current))return;
        if(userNavigation&&current!=null){
            if(previous.size()>=MAX)previous.removeFirst();
            previous.addLast(current);
        }
        current=next;
    }
    String back(){
        while(!previous.isEmpty()){
            String next=previous.removeLast();
            if(!next.equals(current)){current=next;return next;}
        }
        return null;
    }
}
