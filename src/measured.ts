import {nearest,resampleIR} from './hrtf-pack.mjs';
export class MeasuredRenderer{
 input:GainNode; output:GainNode; filters:ConvolverNode[]; gains:GainNode[]; active=0; index=-1; until=0; last=-1;
 constructor(public ctx:AudioContext,public pack:any){
 this.input=ctx.createGain();this.input.channelCount=1;this.input.channelCountMode='explicit';this.output=ctx.createGain();
 this.filters=[ctx.createConvolver(),ctx.createConvolver()];this.gains=[ctx.createGain(),ctx.createGain()];
 this.filters.forEach((n,i)=>{n.normalize=false;this.input.connect(n).connect(this.gains[i]).connect(this.output);this.gains[i].gain.value=i===0?1:0})
 }
 buffer(i:number){const p=this.pack,rate=this.ctx.sampleRate;const a=resampleIR(p.ir.subarray(i*2*p.taps,(i*2+1)*p.taps),p.rate,rate),b=resampleIR(p.ir.subarray((i*2+1)*p.taps,(i*2+2)*p.taps),p.rate,rate);const buf=this.ctx.createBuffer(2,a.length,rate);buf.copyToChannel(a,0);buf.copyToChannel(b,1);return buf}
 update(p:number[]){const t=this.ctx.currentTime;if(t<this.until||t-this.last<.045)return;this.last=t;const i=nearest(this.pack,p);if(i===this.index||i<0)return;
 if(this.index<0){this.filters[0].buffer=this.buffer(i);this.index=i;return}
 const next=1-this.active;this.filters[next].buffer=this.buffer(i);const a=this.gains[this.active].gain,b=this.gains[next].gain;a.cancelScheduledValues(t);b.cancelScheduledValues(t);a.setValueAtTime(1,t);b.setValueAtTime(0,t);a.linearRampToValueAtTime(0,t+.075);b.linearRampToValueAtTime(1,t+.075);this.active=next;this.index=i;this.until=t+.08;
 }
 disconnect(){this.input.disconnect();this.output.disconnect();this.filters.forEach(n=>n.disconnect());this.gains.forEach(n=>n.disconnect())}
}
