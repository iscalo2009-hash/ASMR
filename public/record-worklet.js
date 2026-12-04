import {pcm24} from './pcm24.mjs';
class DiskCapture extends AudioWorkletProcessor{
 constructor(){super();this.active=false;this.size=Math.round(sampleRate*.5);this.buf=new Uint8Array(this.size*9);this.frames=0;this.seq=0;this.port.onmessage=({data:m})=>{if(m.type==='start'){this.frames=0;this.seq=0;this.active=true;this.port.postMessage({type:'started'})}if(m.type==='stop'){this.active=false;this.flush();this.port.postMessage({type:'stopped'})}}}
 flush(){if(!this.frames)return;const n=this.frames*9,buf=this.frames===this.size?this.buf:this.buf.slice(0,n);this.port.postMessage({type:'pcm',seq:this.seq++,bytes:buf.buffer},[buf.buffer]);this.buf=new Uint8Array(this.size*9);this.frames=0}
 process(inputs,outputs){const out=outputs[0]?.[0];if(out)out.fill(0);if(!this.active)return true;const dry=inputs[0]||[],wet=inputs[1]||[];const frames=out?.length||128;for(let i=0;i<frames;i++){const j=this.frames*9;pcm24(dry[0]?.[i]??0,this.buf,j);pcm24(wet[0]?.[i]??0,this.buf,j+3);pcm24(wet[1]?.[i]??wet[0]?.[i]??0,this.buf,j+6);if(++this.frames===this.size)this.flush()}return true}
}
registerProcessor('asmr-disk-capture',DiskCapture);
