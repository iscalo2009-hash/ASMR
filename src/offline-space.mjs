import {nearest,resampleIR} from './hrtf-pack.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function motionTrack(events,fallback=[-.2,0,0]){
 const valid=events.filter(e=>e.id==='mic'&&Number.isFinite(e.time)&&Array.isArray(e.position)&&e.position.length===3&&e.position.every(Number.isFinite)).map(e=>({time:Math.max(0,e.time),position:e.position.slice(),volume:Number.isFinite(e.volume)?clamp(e.volume,0,1):.65,detail:Number.isFinite(e.detail)?clamp(e.detail,-6,6):0})).sort((a,b)=>a.time-b.time);
 if(!valid.length)valid.push({time:0,position:fallback.slice(),volume:.65,detail:0});
 if(valid[0].time>0)valid.unshift({...valid[0],time:0});
 return valid;
}
export class SpatialVoice{
 constructor(pack,events,rate=48000){this.pack=pack;this.rate=rate;this.track=motionTrack(events);this.cursor=0;this.frame=0;this.interval=Math.round(rate*.08);this.fade=Math.round(rate*.075);this.active=null;this.old=null;this.change=0;this.index=-1;this.volume=.65;this.target=.65;this.history=null;this.head=0;this.cache=new Map();}
 at(time){while(this.cursor+1<this.track.length&&this.track[this.cursor+1].time<=time)this.cursor++;const a=this.track[this.cursor],b=this.track[this.cursor+1];if(!b)return a;const t=clamp((time-a.time)/Math.max(1e-9,b.time-a.time),0,1);const p=a.position.map((x,i)=>x+(b.position[i]-x)*t);if(Math.hypot(...p)<.05)return a;return {position:p,volume:a.volume+(b.volume-a.volume)*t};}
 ir(i){if(this.cache.has(i))return this.cache.get(i);const v=[resampleIR(this.pack.earIR(i,0),this.pack.rate,this.rate),resampleIR(this.pack.earIR(i,1),this.pack.rate,this.rate)];if(this.cache.size>=24)this.cache.delete(this.cache.keys().next().value);this.cache.set(i,v);return v;}
 update(){const s=this.at(this.frame/this.rate),i=nearest(this.pack,s.position);this.target=s.volume;if(i<0||i===this.index)return;const ir=this.ir(i);if(!this.history)this.history=new Float32Array(ir[0].length);this.old=this.active;this.active=ir;this.index=i;this.change=this.frame;}
 convolve(ir){let sum=0,j=this.head;for(let k=0;k<ir.length;k++){sum+=ir[k]*this.history[j];if(--j<0)j=this.history.length-1;}return sum;}
 push(x){const out=new Float32Array(x.length*2);for(let i=0;i<x.length;i++,this.frame++){if(this.frame%this.interval===0)this.update();if(!this.active)throw Error('Sin HRTF');this.history[this.head]=x[i];this.volume+=(this.target-this.volume)*.0006;const a=this.old?clamp((this.frame-this.change)/this.fade,0,1):1;for(let c=0;c<2;c++){const v=this.convolve(this.active[c])*a+(a<1?this.convolve(this.old[c])*(1-a):0);out[i*2+c]=clamp(v*this.volume,-1,1);}if(++this.head===this.history.length)this.head=0;if(a===1)this.old=null;}return out;}
}
