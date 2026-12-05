package com.zk.asmrenhancer;
import java.io.*;
import java.nio.*;
import java.util.Arrays;

/** Bounded-memory overlap-add frequency-domain processor. No network or pretrained model. */
public final class Enhancer {
 public static final int H=512,N=2048;
 public static class Config {
  public double target=-27, maxGain=30, noiseDb=2, width=.8, motion=.65, near=.8;
  public double quietDb=-62,typicalDb=-52,activeDb=-36;public boolean automatic=false;
  public SpatialDirector.Plan plan;public ComfortPlan comfort; public int mode=0; // 0 adaptive, 1 stationary, 2 left/right slow, 3 original stereo
 }
 public static final class Bank {
  final float[][][] taps;
  Bank(float[][][] a){taps=a;}
  public static Bank load(InputStream stream)throws IOException{
   try(DataInputStream d=new DataInputStream(new BufferedInputStream(stream))){
    if(d.readInt()!=0x414b4d31||Integer.reverseBytes(d.readInt())!=48000||Integer.reverseBytes(d.readInt())!=1024||Integer.reverseBytes(d.readInt())!=18)throw new IOException("Banco KEMAR inválido");
    float[][][] a=new float[18][2][1024];
    for(int j=0;j<18;j++)for(int e=0;e<2;e++)for(int k=0;k<1024;k++){float v=Float.intBitsToFloat(Integer.reverseBytes(d.readInt()));if(!Float.isFinite(v)||Math.abs(v)>8)throw new IOException("Respuesta inválida");a[j][e][k]=v;}
    if(d.read()!=-1)throw new IOException("Banco incompleto");return new Bank(a);
   }
  }
 }
 static double clamp(double v,double a,double b){return Math.max(a,Math.min(b,v));}
 static double gain(double db){return Math.pow(10,db/20);}
 static final class FFT {
  final double[] cos=new double[N/2],sin=new double[N/2];
  final int[] rev=new int[N];
  FFT(){for(int i=0;i<N/2;i++){cos[i]=Math.cos(2*Math.PI*i/N);sin[i]=Math.sin(2*Math.PI*i/N);}for(int i=0;i<N;i++)rev[i]=Integer.reverse(i) >>> (32-11);}
  void run(double[] r,double[] im,boolean inv){for(int i=0;i<N;i++){int j=rev[i];if(j>i){double t=r[i];r[i]=r[j];r[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
   for(int size=2;size<=N;size*=2){int half=size/2,step=N/size;for(int b=0;b<N;b+=size)for(int k=0;k<half;k++){int i=b+k,j=i+half,t=k*step;double c=cos[t],s=(inv?1:-1)*sin[t],a=r[j]*c-im[j]*s,z=r[j]*s+im[j]*c;r[j]=r[i]-a;im[j]=im[i]-z;r[i]+=a;im[i]+=z;}}if(inv)for(int i=0;i<N;i++){r[i]/=N;im[i]/=N;}
  }
 }
 public static final class Processor {
  final int rate;final Config cfg;final FFT fft=new FFT();final double[][][] hr=new double[18][2][N],hi=new double[18][2][N];
  final double[] prev=new double[H],prevSide=new double[H],win=new double[2*H],re=new double[N],im=new double[N],tr=new double[N],ti=new double[N],floor=new double[N/2+1],mask=new double[N/2+1];
  final double[] toneGain=new double[N/2+1],highCurve=new double[N/2+1],lowCurve=new double[N/2+1];
  final boolean fast; final double[] lr=new double[N/2+1],li=new double[N/2+1];
  final double[][] ola=new double[2][N],out=new double[2][H];
  double slowRms=.002,quiet=.0005,amp=1,limit=1,phase=0,pan=0,hp=0,last=0;long blocks=0;final boolean stereo;double sceneAge=0,sceneTarget=0,sceneHold=7,quietTime=0,proximity=.82;int scene=0;
  public double inputDb=-100,outputDb=-100,position=0;
  public Processor(Bank bank,int rate,Config c,boolean stereo){this(bank,rate,c,stereo,true);}
  Processor(Bank bank,int rate,Config c,boolean stereo,boolean fast){this.fast=fast;
   if(rate<16000||rate>96000)throw new IllegalArgumentException("Frecuencia no admitida");this.rate=rate;cfg=c;this.stereo=stereo;
   for(int i=0;i<win.length;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/win.length);
   for(int k=0;k<=N/2;k++){double hz=k*rate/(double)N;highCurve[k]=hz*hz/(hz*hz+36000000);lowCurve[k]=160000/(hz*hz+160000);}
   Arrays.fill(mask,1);if(c.automatic){quiet=gain(c.quietDb);slowRms=gain(c.activeDb);amp=clamp(gain(c.target-c.activeDb),1,gain(c.maxGain));}
   for(int j=0;j<18;j++)for(int e=0;e<2;e++){float[] v=bank.taps[j][e];double ratio=rate/48000.0;int len=Math.min(N-2*H+1,(int)Math.ceil(v.length*ratio));
    for(int k=0;k<len;k++){double t=k/ratio;int a=Math.min(v.length-1,(int)t);double frac=t-a;hr[j][e][k]=v[a]*(1-frac)+v[Math.min(v.length-1,a+1)]*frac;}
    fft.run(hr[j][e],hi[j][e],false);
   }
  }
  /** Input H frames (mono mid, optional side); returned arrays reused next call. Output has H-frame initial latency. */
  public double[][] process(double[] mid,double[] side){
   double sum=0,peak=0,dt=H/(double)rate,at=Math.max(0,(blocks-1)*H/(double)rate);double hpAlpha=Math.exp(-2*Math.PI*42/rate);
   for(int k=0;k<H;k++){double v=mid[k];hp=v-last+hpAlpha*hp;last=v;mid[k]=hp;sum+=hp*hp;peak=Math.max(peak,Math.abs(hp));}
   double rms=Math.sqrt(sum/H+1e-14);inputDb=20*Math.log10(rms);
   quiet+= (rms<quiet?.035:.00035)*(rms-quiet);quiet=clamp(quiet,.00005,.02);
   boolean active=rms>Math.max(.00018,quiet*1.75);
   double a=1-Math.exp(-dt/(rms>slowRms?.07:.8));
   if(active)slowRms+=a*(rms-slowRms);
   double want=clamp(gain(cfg.target)/Math.max(.0003,slowRms),gain(-12),gain(cfg.maxGain));
   if(cfg.automatic){double relative=clamp((inputDb-cfg.quietDb-1)/13,0,1);double softTarget=cfg.target-8+relative*8;double local=clamp(gain(softTarget)/Math.max(rms,.00015),gain(-12),gain(cfg.maxGain));double baseline=clamp(gain(cfg.target-cfg.activeDb),1,gain(cfg.maxGain));want=relative*(.55*want+.45*local)+(1-relative)*baseline;want=Math.min(want,.62/Math.max(peak,.0001));double k=1-Math.exp(-dt/(want<amp?.045:.9));amp+=k*(want-amp);}else if(active){double k=1-Math.exp(-dt/(want<amp?.075:1.15));amp+=k*(want-amp);}
   if(cfg.comfort!=null){double desiredGain=gain(cfg.comfort.gain(at));amp=desiredGain;}
   // Activity-aware trajectory: slow movement, slower during energetic transients. No semantic inference.
   double motion=cfg.mode==0?cfg.motion:cfg.mode==2?1:0;
   phase+=dt*(.14+.10*motion)*(active?.55:1.0);
   double desired=Math.sin(phase)*75*motion*cfg.width;
   if(cfg.automatic){sceneAge+=dt;quietTime=active?0:quietTime+dt;if(sceneAge>sceneHold&&(quietTime>.28||sceneAge>sceneHold+9)){scene++;double[] route={-64,-64,0,64,64,0,-75,0,75,0};sceneTarget=route[scene%route.length];sceneAge=0;sceneHold=6+(scene*7%9);}desired=sceneTarget;double targetNear=.92-.23*clamp((inputDb-cfg.activeDb)/13,0,1);proximity+=(1-Math.exp(-dt/2.2))*(targetNear-proximity);}
   if(cfg.automatic&&cfg.plan!=null){double t=blocks*H/(double)rate;desired=cfg.plan.angle(t);proximity=cfg.plan.proximity(t);}if(cfg.mode==1||cfg.mode==3)desired=0;
   pan+=(1-Math.exp(-dt/(cfg.automatic?1.35:.55)))*(desired-pan);position=pan;
   Arrays.fill(re,0);Arrays.fill(im,0);
   for(int k=0;k<H;k++){re[k]=prev[k]*win[k];re[k+H]=mid[k]*win[k+H];}
   fft.run(re,im,false);
   double protect=peak>rms*7?.55:1, min=gain(-cfg.noiseDb*protect);
   for(int k=0;k<=N/2;k++){
    double power=re[k]*re[k]+im[k]*im[k],p=Math.max(1e-12,power);
    if(blocks==0)floor[k]=p*.1;
    else {double alpha=p<floor[k]?.08:active?.00003:.003;floor[k]+=alpha*(p-floor[k]);}
    double target=Math.max(min,Math.sqrt(Math.max(0,1-.8*floor[k]/p)));
    if(cfg.noiseDb<=0)target=1;mask[k]+=(target-mask[k])*.2;
   }
   double u=clamp((pan+80)/20,0,8),f=u-Math.floor(u);int j=(int)Math.floor(u),j2=Math.min(8,j+1);
   double near=clamp(cfg.automatic?proximity:cfg.near,0,1),spatial=cfg.mode==3?0:1;double extra=cfg.comfort!=null&&spatial>0?cfg.comfort.near(at)*near:0;double soften=cfg.comfort==null?0:cfg.comfort.soften(at),warm=cfg.comfort==null?0:cfg.comfort.warm(at);
   for(int bin=0;bin<=N/2;bin++)toneGain[bin]=(warm==0&&soften==0)?1:gain(warm*lowCurve[bin]-soften*highCurve[bin]);
   if(fast){
    // For a real signal, negative frequency bins are conjugates. Pack two
    // Hermitian spectra L + iR into one complex IFFT; real and imaginary
    // outputs are exactly the two real time-domain channels.
    double w0=(1-f)*near,w1=f*near,w2=(1-f)*(1-near),w3=f*(1-near);
    for(int e=0;e<2;e++){
     double ear=ComfortPlan.earGain(pan,extra,e);
     double[] a0=hr[j][e],a1=hr[j2][e],a2=hr[9+j][e],a3=hr[9+j2][e];
     double[] b0=hi[j][e],b1=hi[j2][e],b2=hi[9+j][e],b3=hi[9+j2][e];
     for(int k=0;k<=N/2;k++){
      double g=mask[k]*amp*toneGain[k]*ear;
      double ar=(a0[k]*w0+a1[k]*w1+a2[k]*w2+a3[k]*w3)*spatial+1-spatial;
      double ai=(b0[k]*w0+b1[k]*w1+b2[k]*w2+b3[k]*w3)*spatial;
      double xr=(re[k]*ar-im[k]*ai)*g,xi=(re[k]*ai+im[k]*ar)*g;
      if(k==0||k==N/2)xi=0;
      if(e==0){lr[k]=xr;li[k]=xi;}
      else{tr[k]=lr[k]-xi;ti[k]=li[k]+xr;if(k>0&&k<N/2){tr[N-k]=lr[k]+xi;ti[N-k]=-li[k]+xr;}}
     }
    }
    fft.run(tr,ti,true);
    for(int e=0;e<2;e++){
     double[] time=e==0?tr:ti;
     for(int k=0;k<N;k++)ola[e][k]+=time[k];
     for(int k=0;k<H;k++){double sideExtra=stereo?prevSide[k]*amp*(cfg.mode==3?1:.40)*(e==0?1:-1):0;out[e][k]=ola[e][k]+sideExtra;}
     System.arraycopy(ola[e],H,ola[e],0,N-H);Arrays.fill(ola[e],N-H,N,0);
    }
   }else{
   for(int e=0;e<2;e++){
    double ear=ComfortPlan.earGain(pan,extra,e);
    for(int k=0;k<N;k++){int bin=k<=N/2?k:N-k;double g=mask[bin]*amp*toneGain[bin]*ear;
     double ar=(hr[j][e][k]*(1-f)+hr[j2][e][k]*f)*near+(hr[9+j][e][k]*(1-f)+hr[9+j2][e][k]*f)*(1-near);
     double ai=(hi[j][e][k]*(1-f)+hi[j2][e][k]*f)*near+(hi[9+j][e][k]*(1-f)+hi[9+j2][e][k]*f)*(1-near);
     ar=ar*spatial+1-spatial;ai*=spatial;
     tr[k]=(re[k]*ar-im[k]*ai)*g;ti[k]=(re[k]*ai+im[k]*ar)*g;
    }
    fft.run(tr,ti,true);for(int k=0;k<N;k++)ola[e][k]+=tr[k];
    for(int k=0;k<H;k++){double sideExtra=stereo?prevSide[k]*amp*(cfg.mode==3?1:.40)*(e==0?1:-1):0;out[e][k]=ola[e][k]+sideExtra;}
    System.arraycopy(ola[e],H,ola[e],0,N-H);Arrays.fill(ola[e],N-H,N,0);
   }
   }
   double p=0;for(int e=0;e<2;e++)for(int k=0;k<H;k++)p=Math.max(p,Math.abs(out[e][k]));double ceiling=cfg.comfort!=null?.707946:.794328;double needed=Math.min(1,ceiling/Math.max(1e-9,p));limit=needed<limit?needed:Math.min(needed,limit+(1-Math.exp(-dt/.18))*(1-limit));double energy=0;
   for(int e=0;e<2;e++)for(int k=0;k<H;k++){out[e][k]=clamp(out[e][k]*limit,-.794328,.794328);energy+=out[e][k]*out[e][k];}
   outputDb=10*Math.log10(energy/(2*H)+1e-14);System.arraycopy(mid,0,prev,0,H);System.arraycopy(side,0,prevSide,0,H);blocks++;return out;
  }
 }
}
