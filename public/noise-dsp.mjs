import {tailGain} from './acoustic-control.mjs';
import {bandIndex,bandGuidance,updateNoise,spectralGain} from './neural-bands.mjs';
export function fft(re,im,inverse=false){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let a=re[i];re[i]=re[j];re[j]=a;a=im[i];im[i]=im[j];im[j]=a}}
 for(let len=2;len<=n;len*=2){const a=(inverse?2:-2)*Math.PI/len,cr=Math.cos(a),ci=Math.sin(a);for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const k=i+j,l=k+len/2,tr=wr*re[l]-wi*im[l],ti=wr*im[l]+wi*re[l];re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;const nr=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=nr}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}

export class SpectralNoise{
 constructor(rate=48000,n=1024){
  this.n=n;this.h=n/2;this.rate=rate;this.t=0;this.in=new Float64Array(n);this.r=new Float64Array(n);this.i=new Float64Array(n);this.win=Float64Array.from({length:n},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/n)));this.clean=new Float64Array(n*4);this.res=new Float64Array(n*4);this.noise=new Float64Array(n/2+1);this.gains=new Float64Array(n/2+1).fill(1);this.strength=.55;this.protect=.8;this.cal=0;this.count=0;this.ready=false;this.finished=false;this.level=0;this.neuralFactor=1;this.bands=[0,0,0,0];this.noiseBands=[0,0,0,0];this.neuralIn=new Float64Array(n);this.nr=new Float64Array(n);this.ni=new Float64Array(n);this.rawBand=new Float64Array(8);this.wetBand=new Float64Array(8);this.rawAvg=new Float64Array(8);this.wetAvg=new Float64Array(8);this.guides=new Float64Array(8).fill(1);this.power=new Float64Array(n/2+1);this.prevPower=new Float64Array(n/2+1);this.baseNoise=new Float64Array(n/2+1);this.binBands=Uint8Array.from({length:n/2+1},(_,k)=>bandIndex(k*rate/n));this.neuralAmount=.55;this.hybrid=false;this.neuralSamples=0;this.neuralValid=false;this.adapt=true;this.quietFrames=0;this.activity=0;this.adapted=false;this.roomAmount=0;this.roomTail=new Float64Array(8);this.roomDelay=new Float64Array(8*6);this.roomCursor=0;this.roomPrev=new Float64Array(8);this.roomGains=new Float64Array(8).fill(1);this.roomBase=new Float64Array(8);this.roomReduction=0;
 }
 calibrate(seconds=3){this.cal=Math.max(1,Math.ceil(seconds*this.rate/this.h));this.count=0;this.ready=false;this.finished=false;this.noise.fill(0);this.baseNoise.fill(0);this.gains.fill(1);this.quietFrames=0;this.adapted=false;this.guides.fill(1);this.rawAvg.fill(0);this.wetAvg.fill(0);this.roomTail.fill(0);this.roomDelay.fill(0);this.roomPrev.fill(0);this.roomGains.fill(1);this.roomBase.fill(0);this.roomReduction=0;this.roomCursor=0}
 frame(){
  const n=this.n,t=this.t;for(let j=0;j<n;j++){this.r[j]=this.in[(t-n+j)%n]*this.win[j];this.i[j]=0}fft(this.r,this.i);
  const learning=this.cal>0;
  if(learning){this.count++;for(let k=0;k<=n/2;k++){const p=this.r[k]**2+this.i[k]**2;this.noise[k]+=(p-this.noise[k])/this.count}if(--this.cal===0){this.baseNoise.set(this.noise);this.roomBase.fill(0);for(let k=0;k<=n/2;k++)this.roomBase[this.binBands[k]]+=this.baseNoise[k];this.ready=true;this.finished=true}}
  const valid=this.neuralSamples>=this.rate*.5;
  if(valid){for(let j=0;j<n;j++){this.nr[j]=this.neuralIn[(t-n+j)%n]*this.win[j];this.ni[j]=0}fft(this.nr,this.ni)}
  this.rawBand.fill(0);this.wetBand.fill(0);let total=0,baseTotal=0,flux=0;
  for(let k=0;k<=n/2;k++){const p=this.r[k]**2+this.i[k]**2;this.power[k]=p;total+=p;baseTotal+=this.baseNoise[k];flux+=Math.max(0,p-this.prevPower[k]);this.prevPower[k]=p;this.rawBand[this.binBands[k]]+=p;if(valid)this.wetBand[this.binBands[k]]+=this.nr[k]**2+this.ni[k]**2}
  // Conservative acoustic guard: noisy or ambiguous signals are not classified as speech.
  const ratio=total/Math.max(1e-12,baseTotal),rise=flux/Math.max(total,1e-12);
  const candidate=this.ready?Math.max(Math.max(0,Math.min(1,(ratio-1.3)/3)),Math.max(0,Math.min(1,(rise-.45)/.35))):1;
  this.activity+=(candidate-this.activity)*(candidate>this.activity?.65:.035);
  const quiet=this.ready&&!learning&&ratio<1.35&&rise<.48&&this.activity<.15;
  this.quietFrames=quiet?this.quietFrames+1:0;
  this.adapted=this.adapt&&this.quietFrames*this.h/this.rate>=2;
  const wetTotal=this.wetBand.reduce((s,x)=>s+x,0);
  // A disconnected or stalled all-zero neural output must not drive stronger suppression.
  this.neuralValid=valid&&wetTotal>1e-10;
  let mean=0;
  for(let b=0;b<8;b++){this.rawAvg[b]+=.025*(this.rawBand[b]-this.rawAvg[b]);this.wetAvg[b]+=.025*(this.wetBand[b]-this.wetAvg[b]);const g=bandGuidance(this.rawAvg[b],this.wetAvg[b],this.hybrid?0:this.neuralAmount,this.protect,b,this.activity,this.neuralValid&&!learning&&this.ready);this.guides[b]+=(g-this.guides[b])*(g>this.guides[b]?.035:.25);mean+=this.guides[b]}
  this.neuralFactor=mean/8;
  // Bounded late-energy estimate, not WPE or a learned classifier.
  let roomSum=0;for(let b=0;b<8;b++){const p=this.rawBand[b],j=this.roomCursor*8+b,delayed=this.roomDelay[j],prev=this.roomPrev[b];this.roomDelay[j]=p;this.roomTail[b]=Math.max(delayed,this.roomTail[b]*.92);this.roomPrev[b]=p;const fall=Math.max(0,Math.min(1,(prev-p)/Math.max(prev,1e-12)*5));const target=this.ready&&!learning?tailGain(p,this.roomTail[b],this.roomBase[b],fall,rise,this.roomAmount,this.protect):1;this.roomGains[b]+=(target-this.roomGains[b])*(target>this.roomGains[b]?.8:.15);roomSum+=-20*Math.log10(this.roomGains[b]);}this.roomCursor=(this.roomCursor+1)%6;this.roomReduction=roomSum/8;
  this.bands.fill(0);this.noiseBands.fill(0);
  for(let k=0;k<=n/2;k++){
   const p=this.power[k];if(this.adapted)this.noise[k]=updateNoise(this.baseNoise[k],this.noise[k],p,this.quietFrames,this.rate,this.h);
   const noise=this.noise[k],ratio=p/Math.max(noise,1e-12),hz=k*this.rate/n;
   const target=this.ready&&!learning&&this.strength>0&&noise>1e-12?spectralGain(ratio,this.strength,this.protect,this.guides[this.binBands[k]],this.activity,hz):1;
   const combined=target*this.roomGains[this.binBands[k]];
   const bounded=this.hybrid?Math.max(10**(-2/20),combined):Math.max(.22,combined);
   const old=this.gains[k],g=old+(bounded-old)*(bounded>old?.7:.09);this.gains[k]=g;
   const band=hz<400?0:hz<1800?1:hz<5000?2:hz<12000?3:-1;if(band>=0){this.bands[band]+=p*g*g;this.noiseBands[band]+=noise*g*g}
   this.r[k]*=g;this.i[k]*=g;if(k>0&&k<n/2){this.r[n-k]*=g;this.i[n-k]*=g}
  }
  fft(this.r,this.i,true);
  for(let j=0;j<n;j++){const idx=(t+j)%this.clean.length,w=this.win[j],original=this.in[(t-n+j)%n]*w*w,clean=this.r[j]*w;this.clean[idx]+=clean;this.res[idx]+=original-clean}
 }
 process(input,clean,residual,neural){
  this.neuralSamples=neural?Math.min(this.rate*2,this.neuralSamples+input.length):0;
  for(let j=0;j<clean.length;j++){const idx=this.t%this.clean.length,v=input[j]||0;clean[j]=this.clean[idx];residual[j]=this.res[idx];this.clean[idx]=0;this.res[idx]=0;this.in[this.t%this.n]=v;this.neuralIn[this.t%this.n]=neural?.[j]||0;this.level=.999*this.level+.001*v*v;this.t++;if(this.t>=this.n&&(this.t-this.n)%this.h===0)this.frame()}
 }
}