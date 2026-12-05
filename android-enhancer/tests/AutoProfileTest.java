package com.zk.asmrenhancer;
public class AutoProfileTest {
 public static void main(String[] args){
  AutoProfile.Levels l=new AutoProfile.Levels();for(int j=0;j<100;j++){double a=Math.pow(10,(j<10?-63:j<50?-53:j<85?-40:-33)/20.0);for(int i=0;i<8000;i++)l.add(a,8000);}l.finish();
  Enhancer.Config c=AutoProfile.choose(l,-39,-3,false);if(!c.automatic||c.mode!=0||c.maxGain<20||c.noiseDb>2||l.percentile(.5)!=-53)throw new AssertionError("profile");
  float[][][] ir=new float[18][2][1024];for(int j=0;j<18;j++){ir[j][0][0]=.8f;ir[j][1][2]=.7f;}Enhancer.Processor p=new Enhancer.Processor(new Enhancer.Bank(ir),48000,c,false);
  double peak=0,energy=0;for(int j=0;j<1800;j++){double[] m=new double[512],s=new double[512];for(int i=0;i<512;i++)m[i]=(j%200<120?.002:.02)*Math.sin((j*512+i)*.17);if(j==150)m[250]=.68;double[][] a=p.process(m,s);for(double[] b:a)for(double v:b){if(!Double.isFinite(v)||Math.abs(v)>.794329)throw new AssertionError("invalid output");peak=Math.max(peak,Math.abs(v));energy+=v*v;}}
  if(energy<.01||peak<=.01||Math.abs(p.position)<1)throw new AssertionError("inactive motor");System.out.println("Automatic profile regression OK. Max gain "+c.maxGain+" dB, peak "+peak+", pan "+p.position);
 }
}
