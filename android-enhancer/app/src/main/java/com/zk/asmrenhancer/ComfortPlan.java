package com.zk.asmrenhancer;
import java.util.Arrays;
/** Look-ahead local dynamics and a conservative tone/proximity envelope.
 * Not a trained classifier or a predictor of individual tingles. */
public final class ComfortPlan {
 public final float[] gainDb,softenDb,warmDb,extraNear;
 public double minGain=0,maxGain=0;
 ComfortPlan(int n){gainDb=new float[n];softenDb=new float[n];warmDb=new float[n];extraNear=new float[n];}
 public double gain(double t){return SpatialDirector.Plan.interpolate(gainDb,t);}
 public double soften(double t){return SpatialDirector.Plan.interpolate(softenDb,t);}
 public double warm(double t){return SpatialDirector.Plan.interpolate(warmDb,t);}
 public double near(double t){return SpatialDirector.Plan.interpolate(extraNear,t);}
 static int bin(double v){return (int)Enhancer.clamp(Math.round(v)+140,0,140);}
 static double percentile(int[] h,int n,double q){int t=Math.max(1,(int)Math.ceil(n*q)),s=0;for(int i=0;i<h.length;i++){s+=h[i];if(s>=t)return i-140;}return -70;}
 public static ComfortPlan make(SpatialDirector.Analysis a,Enhancer.Config c){
  int n=a.frames.size();ComfortPlan p=new ComfortPlan(n);if(n==0)return p;
  // Robust local distribution in a 60-second centered window. O(n*141), no unbounded audio buffers.
  int radius=150;int[] hist=new int[141];int left=0,right=0;double[] desired=new double[n];
  for(int i=0;i<n;i++){
   while(right<Math.min(n,i+radius+1))hist[bin(a.frames.get(right++).db)]++;
   while(left<Math.max(0,i-radius))hist[bin(a.frames.get(left++).db)]--;
   double localLow=percentile(hist,right-left,.15),localActive=percentile(hist,right-left,.85);
   SpatialDirector.Frame x=a.frames.get(i);double threshold=Math.min(localLow+7,localActive-18);
   double audible=Enhancer.clamp((x.db-threshold)/15,0,1);
   double base=Enhancer.clamp(c.target-localActive,-9,c.maxGain);
   double contrast=Enhancer.clamp((localActive-x.db-6)*.36,0,Math.min(10,c.maxGain));
   // Deep silence must not be raised into an audible background. Smooth weak detail instead.
   double v=base+audible*contrast-(1-audible)*Math.min(5,Math.max(0,base+2));
   double peakDb=x.db+20*Math.log10(Math.max(1,x.crest));
   // Headroom for HRTF gain, linked peak control later in renderer.
   desired[i]=Enhancer.clamp(Math.min(v,-8-peakDb),-20,c.maxGain);
  }
  // Anticipate large peaks with a short look-ahead; recover slowly.
  double g=desired[0],s=0,w=0,z=0;
  for(int i=0;i<n;i++){
   SpatialDirector.Frame f=a.frames.get(i);double target=desired[i];
   for(int j=i+1;j<Math.min(n,i+5);j++)target=Math.min(target,desired[j]+(j-i)*1.8);
   double alpha=target<g?.52:.10;g+=alpha*(target-g);
   boolean quiet=c.plan!=null&&c.plan.type[i]==SpatialDirector.QUIET;
   boolean sharp=f.detail>.12&&f.db>c.activeDb-6;
   boolean transientHit=c.plan!=null&&c.plan.type[i]==SpatialDirector.TRANSIENT;
   double soften=quiet?0:sharp?Enhancer.clamp((f.detail-.12)*4,0,2.5):0;
   s+=(soften-s)*.24;double warm=quiet||transientHit?0:Enhancer.clamp((.12-f.detail)*8,0,.85);
   w+=(warm-w)*.16;
   double nearTarget=quiet?0:transientHit?0:c.plan!=null&&c.plan.type[i]==SpatialDirector.SOFT?.85:.35;
   // Avoid stronger extrapolation just before a sharp impact.
   for(int j=i;j<Math.min(n,i+5);j++)if(c.plan!=null&&c.plan.type[j]==SpatialDirector.TRANSIENT)nearTarget=0;
   z+=(nearTarget-z)*.13;
   p.gainDb[i]=(float)g;p.softenDb[i]=(float)s;p.warmDb[i]=(float)w;p.extraNear[i]=(float)z;
   p.minGain=Math.min(p.minGain,g);p.maxGain=Math.max(p.maxGain,g);
  }return p;
 }
 /** Additional distance asymmetry below 20 cm, a limited physical approximation,
  * not another measured HRTF. Shared spectral response otherwise unchanged. */
 public static double earGain(double pan,double near,int ear){
  double angle=Math.toRadians(pan),r=.2-.055*Enhancer.clamp(near,0,1);
  double ex=ear==0?-.092:.092,dx=Math.sin(angle),dz=Math.cos(angle);
  double d0=Math.hypot(.2*dx-ex,.2*dz),d=Math.max(.035,Math.hypot(r*dx-ex,r*dz));
  return Enhancer.gain(Enhancer.clamp(20*Math.log10(d0/d),0,3.5));
 }
}
