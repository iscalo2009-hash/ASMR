package com.zk.asmrenhancer;
public class ComfortPlanTest {
 public static void main(String[] args){
  SpatialDirector.Analysis a=new SpatialDirector.Analysis();AutoProfile.Levels levels=new AutoProfile.Levels();
  for(int i=0;i<1200;i++){boolean quiet=i%100<15,peak=i%100==60;double db=quiet?-78:peak?-19:i<600?-39:-25;a.frames.add(new SpatialDirector.Frame(db,peak?11:3,peak?8:2,.18));double amp=Math.pow(10,db/20);for(int j=0;j<100;j++)levels.add(amp,500);}
  levels.finish();Enhancer.Config c=AutoProfile.choose(levels,-26.8,-.57,false);c.plan=SpatialDirector.make(a,c.quietDb,c.activeDb);ComfortPlan p=ComfortPlan.make(a,c);
  if(c.maxGain>14||p.maxGain>14||p.minGain>=0)throw new AssertionError("gain bounds");
  for(int i=0;i<p.gainDb.length;i++){if(!Float.isFinite(p.gainDb[i])||p.softenDb[i]<0||p.softenDb[i]>2.51||p.extraNear[i]<0||p.extraNear[i]>1)throw new AssertionError("invalid plan");}
  if(!(ComfortPlan.earGain(-72,1,0)>ComfortPlan.earGain(-72,1,1)))throw new AssertionError("ear distance");
  if(ComfortPlan.earGain(-72,0,0)!=1)throw new AssertionError("measured distance");
  System.out.println("Comfort plan OK: "+p.minGain+" to "+p.maxGain+" dB; "+c.plan.moves+" spatial transitions");
 }
}
