package com.lastlight.fieldreference;
public final class ReaderHistoryCheck {
    private static void eq(String expected,String actual){if(!java.util.Objects.equals(expected,actual))throw new AssertionError("Expected "+expected+" but got "+actual);}
    public static void main(String[] args){
        ReaderHistory h=new ReaderHistory();
        h.reset("home");h.visit("landing",false);eq(null,h.back());
        h.reset("home");h.visit("article",true);h.visit("canonical",false);h.visit("canonical",true);
        eq("home",h.back());eq(null,h.back());
        h.reset("home");h.visit("search-result",true);h.visit("other",true);eq("search-result",h.back());eq("home",h.back());eq(null,h.back());
        h.reset("home");h.visit("article",true);h.visit("home",true);eq("article",h.back());eq("home",h.back());eq(null,h.back());
        h.reset("book-two");eq(null,h.back());
        for(int i=0;i<200;i++)h.visit("page-"+i,true);
        int n=0;while(h.back()!=null)n++;if(n!=128)throw new AssertionError("History bound: "+n);
        System.out.println("Reader history: initial page, redirects, duplicate visits, search, home, book reset, bounded history passed");
    }
}
