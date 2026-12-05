// Conservative single-channel delayed weighted linear prediction (recursive WPE).
// STFT uses 50% square-root Hann overlap and a 4-frame prediction delay.
const N=1024,H=512,K=5,D=4,F=N/2+1,L=D+K;
function fft(r,i,inverse=false){
 for(let a=1,b=0;a<N;a++){let k=N>>1;for(;b&k;k>>=1)b^=k;b^=k;if(a<b){let t=r[a];r[a]=r[b];r[b]=t;t=i[a];i[a]=i[b];i[b]=t;}}
 for(let len=2;len<=N;len*=2){const phi=(inverse?2:-2)*Math.PI/len,cr=Math.cos(phi),ci=Math.sin(phi);for(let a=0;a<N;a+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const b=a+j,c=b+len/2,tr=wr*r[c]-wi*i[c],ti=wr*i[c]+wi*r[c];r[c]=r[b]-tr;i[c]=i[b]-ti;r[b]+=tr;i[b]+=ti;const nr=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=nr;}}}
 if(inverse)for(let j=0;j<N;j++){r[j]/=N;i[j]/=N;}
}
export class RoomPrediction{
 constructor(amount=.35){
  this.amount=Math.max(0,Math.min(1,amount));this.win=Float64Array.from({length:N},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N)));
  this.r=new Float64Array(N);this.i=new Float64Array(N);this.pr=new Float64Array(F*K*K);this.pi=new Float64Array(F*K*K);this.gr=new Float64Array(F*K);this.gi=new Float64Array(F*K);this.hr=new Float64Array(F*L);this.hi=new Float64Array(F*L);this.power=new Float64Array(F);this.xr=new Float64Array(K);this.xi=new Float64Array(K);this.ur=new Float64Array(K);this.ui=new Float64Array(K);this.overlap=new Float64Array(H);this.carry=new Float32Array(H);this.frames=0;this.total=0;this.emitted=0;this.closed=false;
  for(let f=0;f<F;f++)this.reset(f);
 }
 reset(f){const b=f*K*K;this.pr.fill(0,b,b+K*K);this.pi.fill(0,b,b+K*K);this.gr.fill(0,f*K,(f+1)*K);this.gi.fill(0,f*K,(f+1)*K);for(let j=0;j<K;j++)this.pr[b+j*K+j]=1;}
 predict(f,yr,yi){
  const v=f*K,b=f*K*K,h=f*L,slot=this.frames%L;let predR=0,predI=0,energy=0;
  for(let j=0;j<K;j++){const t=h+(this.frames-D-j+L)%L;const xr=this.xr[j]=this.hr[t],xi=this.xi[j]=this.hi[t];energy+=xr*xr+xi*xi;predR+=this.gr[v+j]*xr+this.gi[v+j]*xi;predI+=this.gr[v+j]*xi-this.gi[v+j]*xr;}
  this.hr[h+slot]=yr;this.hi[h+slot]=yi;
  const p=yr*yr+yi*yi;this.power[f]+=.05*(p-this.power[f]);
  if(this.frames<L||energy<1e-9||this.power[f]<1e-9)return [yr,yi];
  let denom=.995*Math.max(this.power[f],p*.1,1e-6);
  for(let a=0;a<K;a++){let ar=0,ai=0;for(let j=0;j<K;j++){const q=b+a*K+j;ar+=this.pr[q]*this.xr[j]-this.pi[q]*this.xi[j];ai+=this.pr[q]*this.xi[j]+this.pi[q]*this.xr[j];}this.ur[a]=ar;this.ui[a]=ai;denom+=this.xr[a]*ar+this.xi[a]*ai;}
  if(!Number.isFinite(denom)||denom<1e-9){this.reset(f);return [yr,yi];}
  const er=yr-predR,ei=yi-predI;let bad=false;
  for(let a=0;a<K;a++){
   const kr=this.ur[a]/denom,ki=this.ui[a]/denom;
   this.gr[v+a]+=kr*er+ki*ei;this.gi[v+a]+=ki*er-kr*ei;
   if(!Number.isFinite(this.gr[v+a])||Math.hypot(this.gr[v+a],this.gi[v+a])>8)bad=true;
   for(let j=0;j<K;j++){const q=b+a*K+j;this.pr[q]=(this.pr[q]-kr*this.ur[j]-ki*this.ui[j])/.995;this.pi[q]=(this.pi[q]-ki*this.ur[j]+kr*this.ui[j])/.995;}
   const diag=b+a*K+a;this.pi[diag]=0;if(!Number.isFinite(this.pr[diag])||this.pr[diag]<=0||this.pr[diag]>1e8)bad=true;
  }
  if(bad){this.reset(f);return [yr,yi];}
  // Bounded subtraction, with extra protection on strong attacks and high frequencies.
  const attack=p>this.power[f]*3?.25:1,high=f>170?.5:1;
  const gain=Math.min(this.amount*.45*attack*high,.28*Math.hypot(yr,yi)/(Math.hypot(predR,predI)+1e-12));
  return [yr-gain*predR,yi-gain*predI];
 }
 frame(x,at,out){
  for(let j=0;j<N;j++){this.r[j]=x[at+j]*this.win[j];this.i[j]=0;}fft(this.r,this.i);
  for(let f=0;f<F;f++){const [r,i]=this.predict(f,this.r[f],this.i[f]);this.r[f]=r;this.i[f]=(f===0||f===F-1)?0:i;if(f>0&&f<F-1){this.r[N-f]=r;this.i[N-f]=-i;}}
  fft(this.r,this.i,true);
  for(let j=0;j<H;j++){const v=this.overlap[j]+this.r[j]*this.win[j];if(this.frames>0&&this.emitted<this.total){out.push(Math.max(-1,Math.min(1,v)));this.emitted++;}this.overlap[j]=this.r[H+j]*this.win[H+j];}this.frames++;
 }
 push(x){if(this.closed)throw Error('Flujo cerrado');this.total+=x.length;const b=new Float32Array(this.carry.length+x.length);b.set(this.carry);b.set(x,this.carry.length);const out=[];let at=0;for(;at+N<=b.length;at+=H)this.frame(b,at,out);this.carry=b.slice(at);return Float32Array.from(out);}
 finish(){if(this.closed)throw Error('Flujo cerrado');this.closed=true;const out=[];while(this.emitted<this.total){const b=new Float32Array(N);b.set(this.carry);this.frame(b,0,out);this.carry=b.slice(H);}return Float32Array.from(out);}
}
