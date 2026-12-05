import {invoke} from '@tauri-apps/api/core';
import {selectGPU,renderFIR} from './gpu-fir.mjs';
import {SpatialVoice} from './offline-space.mjs';
import {matchLevels} from './offline-df.mjs';
import type {RecordingInfo} from './disk-recorder';
const BLOCK=96000;
function decode(s:string){const b=atob(s),x=new Float32Array(b.length/3);for(let i=0,j=0;i<b.length;i+=3,j++)x[j]=((b.charCodeAt(i)|(b.charCodeAt(i+1)<<8)|(b.charCodeAt(i+2)<<16))<<8>>8)/8388608;return x;}
function encode(x:Float32Array){let s='',b=new Uint8Array(x.length*3);for(let i=0;i<x.length;i++){const v=Math.max(-8388608,Math.min(8388607,Math.round(x[i]*8388608)));b[i*3]=v&255;b[i*3+1]=(v>>8)&255;b[i*3+2]=(v>>16)&255;}for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);}
function abortCheck(signal:AbortSignal){if(signal.aborted)throw Error('Cancelado');}
class OfflineWorker{
 worker=new Worker(new URL('./offline-worker.ts',import.meta.url),{type:'module'});
 request(m:any,signal:AbortSignal,onBackend?:(s:string)=>void):Promise<Float32Array|undefined>{return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('Cancelado'));return;}
  let timer:number;const clean=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);this.worker.onmessage=null;this.worker.onerror=null;};const cancel=()=>{clean();reject(Error('Cancelado'));};
  timer=window.setTimeout(()=>{clean();reject(Error('El motor offline no responde'));},60000);signal.addEventListener('abort',cancel,{once:true});
  this.worker.onmessage=({data})=>{clean();if(data.backend)onBackend?.(data.backend);data.ok?resolve(data.samples):reject(Error(data.error))};this.worker.onerror=()=>{clean();reject(Error('Worker offline falló'));};
  if(m.samples)this.worker.postMessage(m,[m.samples.buffer]);else this.worker.postMessage(m);
 });}
 close(){this.worker.terminate();}
}
export async function restoreVoice(info:RecordingInfo,start:number,end:number,limit:number,amount:number,protect:number,signal:AbortSignal,onProgress:(v:number)=>void,preview=false,space?:{pack:any,events:any[]},room=0,gpuPreferred=true,onBackend?:(s:string)=>void,neuralMode='cpu',onNeural?:(s:string)=>void){
 if(info.rate!==48000)throw Error('La restauración requiere grabaciones de 48 kHz');
 const a=Math.max(0,Math.round(start*info.rate)),b=Math.min(info.frames,Math.round(end*info.rate));if(b<=a)throw Error('Selección vacía');
 if(preview&&b-a>12*info.rate)throw Error('Escucha A/B de máximo 12 segundos');
 const spatial=space&&!preview?new SpatialVoice(space.pack,space.events):null;
 let gpu:any=null;let backend='CPU';
 const w=new OfflineWorker();let token:string|undefined;let output=0;const dry=new Float32Array(preview?b-a:0),wet=new Float32Array(preview?b-a:0);
 try{
  await w.request({type:'init',url:new URL(import.meta.env.BASE_URL+'models/restoration.tar.gz',location.href).href,limit,amount,protect,room,neuralMode},signal,onNeural);
  if(spatial&&gpuPreferred){const taps=spatial.ir(0)[0].length;gpu=await selectGPU(taps,onBackend);if(gpu)backend='WebGPU FIR';}else onBackend?.('CPU');
  abortCheck(signal);
  if(!preview)token=await invoke<string>('offline_start',{id:info.id,frames:b-a,start:a,limit,amount,protect,channels:spatial?2:1,room,backend});
  async function accept(samples:Float32Array|undefined){if(!samples?.length)return;abortCheck(signal);if(output+samples.length>b-a)throw Error('Salida demasiado larga');if(preview)wet.set(samples,output);else {let rendered=samples;if(spatial){if(gpu){const p=spatial.plan(samples);try{rendered=await gpu.render(p)}catch(e){gpu.close();gpu=null;backend='CPU (fallback)';onBackend?.(backend);rendered=renderFIR(p);}}else rendered=spatial.push(samples);}for(let at=0;at<samples.length;at+=48000){const ch=spatial?2:1;await invoke('offline_append',{token,offset:output+at,pcm:encode(rendered.subarray(at*ch,Math.min(samples.length,at+48000)*ch))});}}output+=samples.length;}
  // Selection boundary starts a fresh recurrent state; full session does not reset between segments.
  for(let at=a;at<b;){abortCheck(signal);const count=Math.min(BLOCK,b-at),pcm=await invoke<string>('recording_voice_read',{id:info.id,offset:at,count});const x=decode(pcm);if(x.length!==count)throw Error('Lectura incompleta');if(preview)dry.set(x,at-a);await accept(await w.request({type:'push',samples:x},signal));at+=count;onProgress(Math.min(.99,(at-a)/(b-a)));}
  await accept(await w.request({type:'finish'},signal));if(output!==b-a)throw Error('Duración incorrecta');abortCheck(signal);
  const result=preview?{preview:matchLevels(dry,wet)}:{path:await invoke<string>('offline_finish',{token,backend})};token=undefined;onProgress(1);return result;
 }finally{gpu?.close();w.close();if(token)await invoke('offline_abort',{token}).catch(()=>{});}
}
