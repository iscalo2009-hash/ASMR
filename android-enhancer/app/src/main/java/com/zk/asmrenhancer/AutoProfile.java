package com.zk.asmrenhancer;
/** Automatic profile derived from the whole input, not a user-facing editor. */
public final class AutoProfile {
 public static class Levels {
  final long[] histogram=new long[141];double sum;int count;long windows;
  public void add(double x,int rate){sum+=x*x;count++;if(count>=rate)finish();}
  public void finish(){if(count==0)return;double db=10*Math.log10(sum/count+1e-14);histogram[(int)Math.max(0,Math.min(140,Math.round(db)+140))]++;windows++;sum=0;count=0;}
  public double percentile(double q){if(windows==0)return -62;long at=Math.max(1,(long)Math.ceil(windows*q)),s=0;for(int i=0;i<histogram.length;i++){s+=histogram[i];if(s>=at)return i-140;}return 0;}
 }
 public static Enhancer.Config choose(Levels levels,double rms,double peak,boolean stereo){
  Enhancer.Config c=new Enhancer.Config();c.automatic=true;c.quietDb=levels.percentile(.10);c.typicalDb=levels.percentile(.50);c.activeDb=levels.percentile(.85);
  c.target=rms>-32?-27:-29;c.maxGain=Enhancer.clamp(c.target-c.typicalDb+4,6,rms>-32?14:29);c.noiseDb=rms>-32?.65:c.activeDb-c.quietDb>18?1.5:.75;c.width=.9;c.motion=.85;c.near=.9;c.mode=stereo?3:0;return c;
 }
}
