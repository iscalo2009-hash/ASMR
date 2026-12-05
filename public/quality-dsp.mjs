export function qualityTargets(bands,noise,amount,protection,neuralFactor,tone='neutral'){
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 if(!bands.every(Number.isFinite)||!noise.every(Number.isFinite))return [0,0,0];
 const q=clamp(amount,0,1),p=clamp(protection,0,1),eps=1e-12;
 const signal=bands.reduce((s,x)=>s+x,0),floor=noise.reduce((s,x)=>s+x,0);
 if(signal<eps||signal<floor*2.2)return [0,0,0];
 const highSNR=clamp((10*Math.log10((bands[3]+eps)/(noise[3]+eps))-5)/15,0,1);
 const mid=bands[1]+bands[2]+eps;
 const excess=10*Math.log10((bands[3]+eps)/mid);
 const mud=10*Math.log10((bands[0]+eps)/mid);
 const deess=-q*clamp((excess+4)/5,0,1)*3;
 const clarity=q*highSNR*(1-.65*clamp((neuralFactor-1)/.65,0,1))*(1-.45*p)*clamp((-excess-5)/8,0,1)*2;
 const low=-q*clamp((mud-2)/8,0,1)*1.5;
 const presence=tone==='close'?q*.8*highSNR:tone==='soft'?-q*.6:0;
 return [low,clamp(clarity+presence,-1,2),deess];
}
