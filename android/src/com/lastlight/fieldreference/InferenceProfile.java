package com.lastlight.fieldreference;

/** Portable, bounded CPU presets. Never force unsupported CPU instructions. */
final class InferenceProfile {
    final int generationThreads, promptThreads;
    private InferenceProfile(int generation, int prompt) {
        generationThreads=generation;promptThreads=prompt;
    }
    static boolean valid(String mode) {
        return "balanced".equals(mode)||"fast-prompt".equals(mode)||"low-power".equals(mode);
    }
    static InferenceProfile choose(String mode, int available) {
        int cores=Math.max(1,available);
        int generation="low-power".equals(mode)?2:4;
        int prompt="fast-prompt".equals(mode)?6:generation;
        return new InferenceProfile(Math.min(cores,generation),Math.min(cores,prompt));
    }
}
