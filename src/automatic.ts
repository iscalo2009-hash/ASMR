import {invoke} from '@tauri-apps/api/core';
import {autoPlan,LinkedLimiter} from './auto-director.mjs';
import {SpatialVoice} from './offline-space.mjs';
import {GPUFIR} from './gpu-fir.mjs';
import {resampleIR} from './hrtf-pack.mjs';
import type {Studio} from './audio';
type Selection={token:string,name:string};type Info={rate:number,frames:number,rms:number,peak:number,sideRatio:number,features:any[]};
function from64(s:string){const raw=atob(s),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return new Float32Array(bytes.buffer)}
function pcm(x:Float32Array){const b=new Uint8Array(x.length*3);for(let i=0;i<x.length;i++){const v=Math.max(-8388608,Math.min(8388607,Math.round(x[i]*8388608)));b[i*3]=v&255;b[i*3+1]=(v>>8)&255;b[i*3+2]=(v>>16)&255;}let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)}
function check(signal:AbortSignal){if(signal.aborted)throw Error('Cancelado')}
class TaskWorker{worker=new Worker(new URL('./auto-worker.ts',import.meta.url),{type:'module'});request(m:any,signal:AbortSignal,transfers:Transferable[]=[]):Promise<any>{return new Promise((resolve,reject)=>{if(signal.aborted){reject(Error('Cancelado'));return}const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);this.worker.onmessage=null;this.worker.onerror=null};const abort=()=>{done();reject(Error('Cancelado'))};const timer=window.setTimeout(()=>{done();reject(Error('Motor CPU sin respuesta'))},90000);signal.addEventListener('abort',abort,{once:true});this.worker.onmessage=({data})=>{done();data.ok?resolve(data):reject(Error(data.error))};this.worker.onerror=()=>{done();reject(Error('Worker CPU falló'))};this.worker.postMessage(m,transfers)})}close(){this.worker.terminate()}}
async function chooseGPU(taps:number,cpu:TaskWorker,signal:AbortSignal,report:(s:string)=>void){let gpu:any;try{gpu=await GPUFIR.create();check(signal);const count=16384,input=Float32Array.from({length:count+taps-1},(_,i)=>.08*Math.sin(i*.31)),coeff=Float32Array.from({length:4*taps},(_,i)=>.025*Math.sin(i*.71)*Math.exp(-(i%taps)/Math.max(1,taps*.16))),params=new Float32Array(count*4);for(let i=0;i<count;i++){params[i*4]=1;params[i*4+1]=0;params[i*4+2]=i/count;params[i*4+3]=1}const plan={input,coeff,params,count,taps,raw:true};await cpu.request({type:'fir',plan},signal);let t=performance.now();const a=(await cpu.request({type:'fir',plan},signal)).samples as Float32Array,cpuMs=performance.now()-t;await gpu.render(plan);t=performance.now();const b=await gpu.render(plan),gpuMs=performance.now()-t;let err=0;for(let i=0;i<a.length;i++)err=Math.max(err,Math.abs(a[i]-b[i]));if(!Number.isFinite(err)||err>3e-5||gpuMs>=cpuMs*.95)throw Error('GPU no supera FFT CPU');report('CPU + WebGPU · '+gpuMs.toFixed(1)+' ms GPU / '+cpuMs.toFixed(1)+' ms CPU');return gpu}catch(e){gpu?.close();report('CPU FFT · '+String(e));return null}}
export async function runAutomatic(studio:Studio,selection:Selection,signal:AbortSignal,status:(s:string,p:number|null)=>void,backend:(s:string)=>void,summary:(s:string)=>void,preferGPU=true){const token=selection.token;const prep=new TaskWorker(),fir=new TaskWorker();let gpu:any=null,finished=false,mode='CPU FFT';let poll:number|undefined;
 const cancel=()=>void invoke('auto_cancel',{token}).catch(()=>{});signal.addEventListener('abort',cancel,{once:true});
 try{
  check(signal);status('Decodificando y analizando archivo',null);poll=window.setInterval(()=>void invoke<number>('auto_status',{token}).then(n=>status('Analizando · '+n.toLocaleString('es')+' muestras',null)).catch(()=>{}),650);
  const info=await invoke<Info>('auto_decode',{token});clearInterval(poll);poll=undefined;check(signal);
  // Derive deterministic variation from the recording, no periodic orbit or duplicated source audio.
  let seed=2166136261;for(const f of info.features){seed=Math.imul(seed^Math.round(f.db*10),16777619);seed=Math.imul(seed^Math.round(f.detail*1000),16777619);}
  const plan=autoPlan(info,seed);summary((info.frames/info.rate/60).toFixed(1)+' min · '+info.rate+' Hz · '+info.rms.toFixed(1)+' dBFS · '+(plan.realStereo?'Estéreo amplio conservado':plan.moves+' transiciones contextuales')+' · ganancia máxima '+plan.maxGain.toFixed(1)+' dB');
  await prep.request({type:'init',plan},signal);
  let spatial:any=null;if(!plan.realStereo){status('Preparando KEMAR y aceleración',.08);await studio.prepareHrtf();check(signal);spatial=new SpatialVoice(studio.hrtfPack,[{type:'audio-levels',time:0,compensate:true,proximity:.45},...plan.events],info.rate);spatial.volume=1;spatial.target=1;
    const taps=resampleIR(studio.hrtfPack.earIR(0,0),studio.hrtfPack.rate,info.rate).length;
    if(preferGPU)gpu=await chooseGPU(taps,fir,signal,backend);if(gpu)mode='CPU + WebGPU';else if(!preferGPU)backend('CPU FFT');
  }else{mode='CPU · estéreo conservado';backend(mode)}
  await invoke('auto_output_start',{token});const limiter=new LinkedLimiter(info.rate),BLOCK=48000;
  async function prepare(offset:number){check(signal);const count=Math.min(BLOCK,info.frames-offset);const samples=from64(await invoke<string>('auto_read',{token,offset,count}));if(samples.length!==count*2)throw Error('Lectura incompleta');const data=await prep.request({type:'shape',samples},signal,[samples.buffer]);return {offset,count,mid:data.mid as Float32Array,side:data.side as Float32Array}}
  let next=prepare(0);
  for(let offset=0;offset<info.frames;){check(signal);const item=await next;const end=offset+item.count;const pending=end<info.frames?prepare(end):null;pending?.catch(()=>{}); // CPU decode/shape next block overlaps GPU or CPU FIR.
   let result:Float32Array;try{if(spatial){const p=spatial.plan(item.mid);p.raw=true;if(gpu){try{result=await gpu.render(p)}catch(e){gpu.close();gpu=null;mode='CPU FFT (fallback)';backend(mode);result=(await fir.request({type:'fir',plan:p},signal)).samples}}else result=(await fir.request({type:'fir',plan:p},signal)).samples;
    if(plan.narrowStereo)for(let i=0;i<item.count;i++){result[i*2]+=item.side[i]*.4;result[i*2+1]-=item.side[i]*.4;}
   }else{result=new Float32Array(item.count*2);for(let i=0;i<item.count;i++){result[i*2]=item.mid[i]+item.side[i];result[i*2+1]=item.mid[i]-item.side[i];}}
   check(signal);limiter.push(result);await invoke('auto_append',{token,offset,pcm:pcm(result)});status('Render binaural · '+mode,.1+.89*end/info.frames);offset=end;
   }catch(e){if(pending)await pending.catch(()=>{});throw e}
   if(pending)next=pending;
  }
  check(signal);const path=await invoke<string>('auto_finish',{token,backend:mode,moves:plan.moves});finished=true;status('Audio terminado',1);return path;
 }finally{if(poll!==undefined)clearInterval(poll);signal.removeEventListener('abort',cancel);gpu?.close();prep.close();fir.close();if(!finished)await invoke('auto_discard',{token}).catch(()=>{})}
}
