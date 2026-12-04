export function fft(re,im,inverse=false){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let a=re[i];re[i]=re[j];re[j]=a;a=im[i];im[i]=im[j];im[j]=a}}
 for(let len=2;len<=n;len*=2){const a=(inverse?2:-2)*Math.PI/len,cr=Math.cos(a),ci=Math.sin(a);for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const k=i+j,l=k+len/2,tr=wr*re[l]-wi*im[l],ti=wr*im[l]+wi*re[l];re[l]=re[k]-tr;im[l]=im[k]-ti;re[k]+=tr;im[k]+=ti;const nr=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=nr}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}

export class SpectralNoise{
 constructor(rate=48000,n=1024){
  this.n=n;this.h=n/2;this.rate=rate;this.t=0;this.in=new Float64Array(n);this.r=new Float64Array(n);this.i=new Float64Array(n);this.win=Float64Array.from({length:n},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/n)));this.clean=new Float64Array(n*4);this.res=new Float64Array(n*4);this.noise=new Float64Array(n/2+1);this.gains=new Float64Array(n/2+1).fill(1);this.strength=.55;this.protect=.8;this.cal=0;this.count=0;this.ready=false;this.finished=false;this.level=0;this.neuralFactor=1;this.bands=[0,0,0,0];this.noiseBands=[0,0,0,0];
 }
 calibrate(seconds=3){this.cal=Math.max(1,Math.ceil(seconds*this.rate/this.h));this.count=0;this.ready=false;this.finished=false;this.noise.fill(0);this.gains.fill(1)}
 frame(){
  const n=this.n,t=this.t;for(let j=0;j<n;j++){this.r[j]=this.in[(t-n+j)%n]*this.win[j];this.i[j]=0}fft(this.r,this.i);
  const learning=this.cal>0;
  if(learning){this.count++;for(let k=0;k<=n/2;k++){const p=this.r[k]**2+this.i[k]**2;this.noise[k]+=(p-this.noise[k])/this.count}if(--this.cal===0){this.ready=true;this.finished=true}}
  this.bands.fill(0);this.noiseBands.fill(0);
  for(let k=0;k<=n/2;k++){
   const p=this.r[k]**2+this.i[k]**2,noise=this.noise[k],ratio=p/Math.max(noise,1e-12);
   let target=1;
   if(this.ready&&!learning&&this.strength>0&&noise>1e-12){
    const freq=k*this.rate/n;
    const protection=(freq>=1200&&freq<=12000)?this.protect:0;
    // A modest spectral floor protects quiet textures; high-SNR bins stay unchanged.
    const floor=Math.max(.22,1-this.strength*(.78-.35*protection)*this.neuralFactor);
    const probability=Math.max(0,Math.min(1,(5-ratio)/4));
    target=1-(1-floor)*probability;
   }
   const old=this.gains[k],g=old+(target-old)*(target>old?.55:.12);this.gains[k]=g;
   const hz=k*this.rate/n,band=hz<400?0:hz<1800?1:hz<5000?2:hz<12000?3:-1;if(band>=0){this.bands[band]+=p*g*g;this.noiseBands[band]+=noise*g*g}
   this.r[k]*=g;this.i[k]*=g;if(k>0&&k<n/2){this.r[n-k]*=g;this.i[n-k]*=g}
  }
  fft(this.r,this.i,true);
  for(let j=0;j<n;j++){const idx=(t+j)%this.clean.length,w=this.win[j],original=this.in[(t-n+j)%n]*w*w,clean=this.r[j]*w;this.clean[idx]+=clean;this.res[idx]+=original-clean}
 }
 process(input,clean,residual){
  for(let j=0;j<clean.length;j++){const idx=this.t%this.clean.length,v=input[j]||0;clean[j]=this.clean[idx];residual[j]=this.res[idx];this.clean[idx]=0;this.res[idx]=0;this.in[this.t%this.n]=v;this.level=.999*this.level+.001*v*v;this.t++;if(this.t>=this.n&&(this.t-this.n)%this.h===0)this.frame()}
 }
}