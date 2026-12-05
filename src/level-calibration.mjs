// One shared gain for both ears: never normalize L and R independently.
export const dbGain=db=>Math.pow(10,Math.max(-60,Math.min(36,Number.isFinite(db)?db:0))/20);
export function calibratedPair(left,right,radius,enabled=true){
 if(!enabled)return [left,right];
 let energy=0;for(const a of [left,right])for(const v of a)energy+=v*v;
 const rms=Math.sqrt(energy/2),distance=Math.max(.2,Math.min(1.1,Number.isFinite(radius)?radius:.2));
 const target=.82*Math.pow(.2/distance,.25);
 const gain=Math.max(.05,Math.min(64,target/Math.max(1e-8,rms)));
 return [Float32Array.from(left,v=>v*gain),Float32Array.from(right,v=>v*gain)];
}
export function settings(v={}){const n=(x,d,a,b)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):d;return {micGain:n(v.micGain,0,-12,24),monitor:n(v.monitor,.65,0,1),spatialGain:n(v.spatialGain,0,-12,18),natural:v.natural!==false,compensate:v.compensate!==false,device:typeof v.device==='string'?v.device:''};}
