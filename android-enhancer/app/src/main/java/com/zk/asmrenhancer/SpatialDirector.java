package com.zk.asmrenhancer;
import java.util.ArrayList;
/** Offline acoustic event plan; heuristic labels describe signal features, not semantic sources. */
public final class SpatialDirector {
 public static final int QUIET=0,SOFT=1,SUSTAINED=2,TRANSIENT=3;
 public static final class Frame {
  public final double db,crest,concentration,detail;
  public Frame(double db,double crest,double concentration,double detail){this.db=db;this.crest=crest;this.concentration=concentration;this.detail=detail;}
 }
 public static final class Analysis {
  final ArrayList<Frame> frames=new ArrayList<>();double sum,peak,diff,last,sub,subPeak;int count,subCount;
  public void add(double x,int rate){double d=x-last;last=x;diff+=d*d;sum+=x*x;sub+=x*x;peak=Math.max(peak,Math.abs(x));count++;subCount++;if(subCount>=rate/50){subPeak=Math.max(subPeak,sub/subCount);sub=0;subCount=0;}if(count>=rate/5)finish();}
  public void finish(){if(count==0)return;if(subCount>0)subPeak=Math.max(subPeak,sub/subCount);double e=sum/count;frames.add(new Frame(10*Math.log10(e+1e-14),peak/Math.sqrt(e+1e-14),subPeak/(e+1e-14),diff/(sum+1e-12)));sum=peak=diff=sub=subPeak=0;count=subCount=0;}
 }
 public static final class Plan {
  public final float[] azimuth,near;public final byte[] type;
  public final int[] counts=new int[4];public int moves;
  Plan(int n){azimuth=new float[n];near=new float[n];type=new byte[n];}
  public double angle(double seconds){return interpolate(azimuth,seconds);}
  public double proximity(double seconds){return interpolate(near,seconds);}
  static double interpolate(float[] a,double s){if(a.length==0)return 0;double x=Math.max(0,Math.min(a.length-1,s*5));int i=(int)x;return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*(x-i);}
 }
 static int label(Frame f,double quiet,double active){
  if(f.db<quiet+5)return QUIET;
  if(f.crest>11&&f.concentration>4.4&&f.db>quiet+10)return TRANSIENT;
  if(f.db<active-5||f.detail>.12)return SOFT;
  return SUSTAINED;
 }
 public static Plan make(Analysis a,double quiet,double active){
  int n=a.frames.size();Plan p=new Plan(n);if(n==0)return p;
  int[] hist=new int[141];int left=0,right=0;for(int i=0;i<n;i++){while(right<Math.min(n,i+151)){hist[(int)Enhancer.clamp(Math.round(a.frames.get(right++).db)+140,0,140)]++;}while(left<Math.max(0,i-150)){hist[(int)Enhancer.clamp(Math.round(a.frames.get(left++).db)+140,0,140)]--;}int count=right-left;double q=Math.min(quiet+16,ComfortPlan.percentile(hist,count,.15)),a85=ComfortPlan.percentile(hist,count,.85);q=Math.min(q,a85-18);int t=label(a.frames.get(i),q,a85);p.type[i]=(byte)t;p.counts[t]++;}
  double angle=0,near=.7,target=0;int stable=0,side=-1,quietRun=0;int lastType=QUIET;boolean pending=false;
  for(int i=0;i<n;i++){
   int t=p.type[i];Frame f=a.frames.get(i);int ahead=t;for(int j=i+1;j<Math.min(n,i+6);j++)if(p.type[j]!=QUIET){ahead=p.type[j];break;}
   quietRun=t==QUIET?quietRun+1:0;stable++;
   // Reposition during a pause preceding a new acoustic event, not by elapsed time alone.
   if(stable>=32&&quietRun>=3&&ahead!=QUIET&&!pending){side=-side;target=ahead==SOFT?side*78:ahead==TRANSIENT?side*25:side*55;stable=0;pending=true;p.moves++;}
   else if(t!=QUIET&&lastType!=t&&lastType!=QUIET&&stable>=55){
    int matches=0;for(int j=i;j<Math.min(n,i+8);j++)if(p.type[j]==t)matches++;
    if(matches>=5&&t!=TRANSIENT){side=-side;target=t==SOFT?side*75:side*48;stable=0;p.moves++;}
   }
   if(t!=QUIET)pending=false;
   double distance=t==SOFT?.98:t==SUSTAINED?.82:t==TRANSIENT?.38:near;
   // Look ahead for sharp transients: pull back gently before they arrive.
   for(int j=i;j<Math.min(n,i+4);j++)if(p.type[j]==TRANSIENT)distance=Math.min(distance,.40);
   if(t==TRANSIENT&&f.db>active+8)distance=.15;
   near+=Math.max(-.10,Math.min(.065,(distance-near)*.20));
   angle+=Math.max(-5,Math.min(5,(target-angle)*.20));
   p.azimuth[i]=(float)angle;p.near[i]=(float)near;lastType=t;
  }
  return p;
 }
}
