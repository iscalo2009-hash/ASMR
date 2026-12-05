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
export function settings(v={}){const n=(x,d,a,b)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):d;return {micGain:n(v.micGain,0,-12,24),monitor:n(v.monitor,.65,0,1),spatialGain:n(v.spatialGain,0,-12,18),proximity:n(v.proximity,.8,0,1),natural:v.natural!==false,compensate:v.compensate!==false,device:typeof v.device==='string'?v.device:''};}

// Approximation below measured 20 cm: ear-distance level and low-frequency proximity.
export function nearPair(left,right,position,measuredRadius,amount=.8,rate=48000){
 const r=Math.hypot(...position);if(r>=.2||amount<=0||r<1e-6)return [left,right];const ref=Math.max(.2,measuredRadius),p=position.map(v=>v*ref/r);
 const a=Math.max(0,Math.min(1,amount)),alpha=1-Math.exp(-2*Math.PI*700/rate);
 return [left,right].map((ir,i)=>{const ear=i===0?-.092:.092,actual=Math.max(.025,Math.hypot(position[0]-ear,position[1],position[2])),base=Math.hypot(p[0]-ear,p[1],p[2]);const db=Math.min(9,Math.max(0,20*Math.log10(base/actual)))*a;const gain=dbGain(db),bass=dbGain(Math.min(3,db*.35))-1;let low=0;return Float32Array.from(ir,v=>{low+=alpha*(v-low);return gain*(v+bass*low)});});
}
