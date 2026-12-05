package com.zk.asmrenhancer;
public class SpatialDirectorTest {
 public static void main(String[] args){
  SpatialDirector.Analysis a=new SpatialDirector.Analysis();
  for(int i=0;i<350;i++){boolean gap=i%70>=55&&i%70<65;boolean sharp=i%70==30; a.frames.add(new SpatialDirector.Frame(gap?-70:sharp?-28:-50,sharp?20:4,sharp?7:1.8,.13));}
  SpatialDirector.Plan p=SpatialDirector.make(a,-65,-35);
  if(p.counts[SpatialDirector.TRANSIENT]!=5||p.moves<2||p.moves>10)throw new AssertionError("events "+p.moves);
  for(int i=1;i<p.azimuth.length;i++){if(Math.abs(p.azimuth[i]-p.azimuth[i-1])>5.01||p.near[i]<0||p.near[i]>1)throw new AssertionError("motion discontinuity");}
  if(p.near[30]>=p.near[20])throw new AssertionError("transient proximity");
  System.out.println("Content-aware plan: "+p.moves+" transitions, "+p.counts[SpatialDirector.TRANSIENT]+" transients");
 }
}
