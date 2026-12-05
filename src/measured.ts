import {calibratedPair,nearPair} from './level-calibration.mjs';
import {nearest,resampleIR} from './hrtf-pack.mjs';
export class MeasuredRenderer{
 input:GainNode; output:GainNode; filters:ConvolverNode[]; gains:GainNode[]; active=0; index=-1; until=0; last=-1;nearKey='';
 constructor(public ctx:AudioContext,public pack:any,public compensate=true){
 this.input=ctx.createGain();this.input.channelCount=1;this.input.channelCountMode='explicit';this.output=ctx.createGain();
 this.filters=[ctx.createConvolver(),ctx.createConvolver()];this.gains=[ctx.createGain(),ctx.createGain()];
 this.filters.forEach((n,i)=>{n.normalize=false;this.input.connect(n).connect(this.gains[i]).connect(this.output);this.gains[i].gain.value=i===0?1:0})
 }
 buffer(i:number,position:number[],proximity:number){const p=this.pack,rate=this.ctx.sampleRate;const a=resampleIR(p.earIR(i,0),p.rate,rate),b=resampleIR(p.earIR(i,1),p.rate,rate);const radius=Math.hypot(...p.positions.subarray(i*3,i*3+3)),pair=calibratedPair(a,b,radius,this.compensate);const [l,r]=nearPair(pair[0],pair[1],position,radius,proximity,rate);const buf=this.ctx.createBuffer(2,l.length,rate);buf.copyToChannel(l,0);buf.copyToChannel(r,1);return buf}
 setCompensation(on:boolean){if(this.compensate===on)return;this.compensate=on;this.index=-2;}
 update(p:number[],proximity=.8){const t=this.ctx.currentTime;if(t<this.until||t-this.last<.045)return;this.last=t;const i=nearest(this.pack,p);const key=Math.hypot(...p)<.2?p.map(v=>Math.round(v*200)).join(':')+':'+Math.round(proximity*20):'';if((i===this.index&&key===this.nearKey)||i<0)return;this.nearKey=key;
 if(this.index===-1){this.filters[0].buffer=this.buffer(i,p,proximity);this.index=i;return}
 const next=1-this.active;this.filters[next].buffer=this.buffer(i,p,proximity);const a=this.gains[this.active].gain,b=this.gains[next].gain;a.cancelScheduledValues(t);b.cancelScheduledValues(t);a.setValueAtTime(1,t);b.setValueAtTime(0,t);a.linearRampToValueAtTime(0,t+.075);b.linearRampToValueAtTime(1,t+.075);this.active=next;this.index=i;this.until=t+.08;
 }
 disconnect(){this.input.disconnect();this.output.disconnect();this.filters.forEach(n=>n.disconnect());this.gains.forEach(n=>n.disconnect())}
}
