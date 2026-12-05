import {FRAME,findDelay,compareAligned,acceptBackend,probeSignal} from './neural-gpu-check.mjs';
class OnnxFrame{
 state=new Float32Array(45304);pad:Float32Array[]=[];extra=0;
 constructor(public ort:any,public session:any,public limit:number){}
 reset(){this.state=new Float32Array(45304);this.pad=[];}
 async process(x:Float32Array){const t=this.ort.Tensor;const out=await this.session.run({input_frame:new t('float32',x,[FRAME]),states:new t('float32',this.state,[45304]),atten_lim_db:new t('float32',Float32Array.of(this.limit),[1])});const y=out.enhanced_audio_frame?.data,s=out.new_states?.data;if(!(y instanceof Float32Array)||y.length!==FRAME||!(s instanceof Float32Array)||s.length!==45304||!y.every(Number.isFinite)||!s.every(Number.isFinite))throw Error('Salida ONNX incompatible');this.state=s.slice();const wet=y.slice();if(!this.extra)return wet;this.pad.push(wet);return this.pad.length>this.extra?this.pad.shift()!:new Float32Array(FRAME);}
 async close(){await this.session.release();}
}
export async function chooseNeuralGPU(base:string,limit:number,mode:string,makeCPU:()=>Promise<any>,live:boolean){
 if(mode==='cpu'||!(globalThis.navigator as any)?.gpu)return {gpu:null,reason:'CPU/WASM · WebGPU no solicitado o disponible'};
 let cpu:any,model:OnnxFrame|undefined,session:any;
 try{
  const url=new URL('gpu/ort.webgpu.min.mjs',base).href;const ort:any=await import(/* @vite-ignore */ url);
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=new URL('gpu/',base).href;
  ort.env.webgpu.powerPreference='high-performance';ort.env.webgpu.forceFallbackAdapter=false;let kernels=0;ort.env.webgpu.profiling={mode:'default',ondata:()=>{kernels++;}};
  const adapter=await (navigator as any).gpu.requestAdapter({powerPreference:'high-performance'});if(!adapter||adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)throw Error('GPU física no disponible');
  session=await ort.InferenceSession.create(new URL('gpu/denoiser_model.onnx',base).href,{executionProviders:['webgpu','wasm'],graphOptimizationLevel:'all'});
  if(!['input_frame','states','atten_lim_db'].every(n=>session.inputNames.includes(n))||!['enhanced_audio_frame','new_states'].every(n=>session.outputNames.includes(n)))throw Error('Contrato ONNX incorrecto');
  model=new OnnxFrame(ort,session,limit);session=undefined;cpu=await makeCPU();
  const x=probeSignal(),a=new Float32Array(x.length),b=new Float32Array(x.length),times:number[]=[];
  const begin=performance.now();for(let i=0;i<x.length;i+=FRAME)a.set(cpu.process(x.slice(i,i+FRAME)),i);const cpuMs=(performance.now()-begin)/(x.length/FRAME);
  await model.process(x.slice(0,FRAME));await model.process(x.slice(FRAME,2*FRAME));ort.env.webgpu.profiling.mode='off';model.reset();let gpuMs=0;
  for(let i=0;i<x.length;i+=FRAME){const t=performance.now();b.set(await model.process(x.slice(i,i+FRAME)),i);const ms=performance.now()-t;if(i>=FRAME*10){times.push(ms);gpuMs+=ms;}if(ms>1500)throw Error('GPU demasiado lenta');}
  times.sort((a,b)=>a-b);const cpuDelay=findDelay(x,a),gpuDelay=findDelay(x,b),parity=compareAligned(a,b,cpuDelay,gpuDelay);
  const report={...parity,cpuDelay,gpuDelay,kernels,cpuMs,gpuMs:gpuMs/times.length,p95:times[Math.min(times.length-1,Math.floor(times.length*.95))]};
  if(!acceptBackend(report,live,mode==='gpu'))throw Error('GPU no supera equivalencia/rendimiento: '+JSON.stringify(report));
  model.reset();model.extra=3-gpuDelay;return {gpu:model,reason:'WebGPU ONNX híbrido · '+report.gpuMs.toFixed(2)+' ms/trama',report};
 }catch(e){await model?.close().catch(()=>{});await session?.release().catch(()=>{});return {gpu:null,reason:'CPU/WASM · '+String(e)};}finally{cpu?.destroy();}
}
