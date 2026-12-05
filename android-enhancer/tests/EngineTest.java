package com.zk.asmrenhancer;
import java.util.Arrays;
public class EngineTest {
 public static void main(String[] args)throws Exception{
  float[][][] ir=new float[18][2][1024];for(int i=0;i<18;i++){ir[i][0][0]=1;ir[i][1][2]=.6f;}
  Enhancer.Config c=new Enhancer.Config();c.noiseDb=0;c.mode=1;c.maxGain=0;c.target=-10;
  Enhancer.Processor p=new Enhancer.Processor(new Enhancer.Bank(ir),48000,c,false);
  double peak=0,energy=0;for(int j=0;j<300;j++){double[] m=new double[512],s=new double[512];for(int i=0;i<512;i++)m[i]=.03*Math.sin((i+j*512)*.06);double[][] out=p.process(m,s);for(double[] ch:out)for(double x:ch){if(!Double.isFinite(x)||Math.abs(x)>.794329)throw new AssertionError("limiter");peak=Math.max(peak,Math.abs(x));energy+=x*x;}}
  if(peak<.001||energy<=0)throw new AssertionError("silent output");System.out.println("DSP regression OK: "+peak);
 }
}
