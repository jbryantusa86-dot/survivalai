package com.lastlight.fieldreference;
public final class InferenceProfileCheck {
    public static void main(String[] args) {
        int count=0;
        for(int cores:new int[]{-1,0,1,2,3,4,5,6,8,16}) {
            for(String mode:new String[]{"balanced","fast-prompt","fast-answer","low-power","unknown",null}) {
                InferenceProfile p=InferenceProfile.choose(mode,cores);
                int available=Math.max(1,cores);
                int gen=Math.min(available,"low-power".equals(mode)?2:"fast-answer".equals(mode)?6:4);
                int prompt=Math.min(available,"fast-prompt".equals(mode)||"fast-answer".equals(mode)?6:gen);
                if(p.generationThreads!=gen||p.promptThreads!=prompt)throw new AssertionError("Bad profile "+mode+" for "+cores);
                count++;
            }
        }
        for(String mode:new String[]{"balanced","fast-prompt","fast-answer","low-power"}) {
            if(!InferenceProfile.valid(mode))throw new AssertionError(mode);count++;
        }
        for(String mode:new String[]{"",null,"unknown","FAST","6"}) {
            if(InferenceProfile.valid(mode))throw new AssertionError("Unexpected profile");count++;
        }
        System.out.println(count+" CPU profile checks passed");
        int wakeCount=0;
        for(String phase:new String[]{"idle","loading","processing","generating","ready","stopped","error","unknown",null}){
            boolean active="loading".equals(phase)||"processing".equals(phase)||"generating".equals(phase);
            if(InferenceProfile.isActivePhase(phase)!=active)throw new AssertionError("Active phase "+phase);
            for(boolean enabled:new boolean[]{false,true})for(boolean cancelled:new boolean[]{false,true})for(boolean closed:new boolean[]{false,true}){
                boolean expected=active&&enabled&&!cancelled&&!closed;
                if(InferenceProfile.keepScreenAwake(enabled,phase,cancelled,closed)!=expected)throw new AssertionError("Wake policy "+phase+" "+enabled+" "+cancelled+" "+closed);
                wakeCount++;
            }
        }
        System.out.println(wakeCount+" inference screen-awake policy checks passed");
    }
}
