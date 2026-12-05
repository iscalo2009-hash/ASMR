import {pcm24} from './pcm24.mjs';
const STEM_SLOTS=8;
class DiskCapture extends AudioWorkletProcessor{
 constructor(){super();this.active=false;this.paused=false;this.size=Math.round(sampleRate*.5);this.buf=new Uint8Array(this.size*9);this.frames=0;this.seq=0;this.slots=new Map();this.port.onmessage=({data:m})=>{
  if(m.type==='assign'&&Number.isInteger(m.slot)&&m.slot>=0&&m.slot<STEM_SLOTS&&!this.slots.has(m.slot))this.slots.set(m.slot,{name:String(m.name).slice(0,120),buffer:new Uint8Array(this.size*6)});
  if(m.type==='start'){this.frames=0;this.seq=0;this.paused=false;this.active=true;this.port.postMessage({type:'started'})}
  if(m.type==='pause'){this.paused=true;this.flush();this.port.postMessage({type:'paused'})}
  if(m.type==='resume'){this.paused=false;this.port.postMessage({type:'resumed'})}
  if(m.type==='stop'){this.active=false;this.flush();this.port.postMessage({type:'stopped'})}
 };}
 flush(){if(!this.frames)return;const n=this.frames*9,buf=this.frames===this.size?this.buf:this.buf.slice(0,n);const stems=[],transfer=[buf.buffer];for(const [slot,s] of this.slots){const b=this.frames===this.size?s.buffer:s.buffer.slice(0,this.frames*6);stems.push({slot,name:s.name,bytes:b.buffer});transfer.push(b.buffer);s.buffer=new Uint8Array(this.size*6);}this.port.postMessage({type:'pcm',seq:this.seq++,bytes:buf.buffer,stems},transfer);this.buf=new Uint8Array(this.size*9);this.frames=0}
 process(inputs,outputs){const out=outputs[0]?.[0];if(out)out.fill(0);if(!this.active||this.paused)return true;const dry=inputs[0]||[],wet=inputs[1]||[];const frames=out?.length||128;for(let i=0;i<frames;i++){const j=this.frames*9,k=this.frames*6;pcm24(dry[0]?.[i]??0,this.buf,j);pcm24(wet[0]?.[i]??0,this.buf,j+3);pcm24(wet[1]?.[i]??wet[0]?.[i]??0,this.buf,j+6);for(const [slot,s] of this.slots){const input=inputs[slot+2]||[];pcm24(input[0]?.[i]??0,s.buffer,k);pcm24(input[1]?.[i]??input[0]?.[i]??0,s.buffer,k+3);}if(++this.frames===this.size)this.flush()}return true}
}
registerProcessor('asmr-disk-capture',DiskCapture);
