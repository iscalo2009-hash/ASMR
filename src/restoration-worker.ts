import {DeepFilter} from '@lofcz/deepfilternet-web';
import wasmUrl from '@lofcz/deepfilternet-web/df_bg.wasm?url';
import {chooseNeuralGPU} from './neural-gpu';
self.onmessage=async({data})=>{
 try{
  const response=await fetch(data.modelUrl);if(!response.ok)throw Error('Modelo local no disponible');
  const bytes=new Uint8Array(await response.arrayBuffer()),makeCPU=()=>DeepFilter.create({wasmUrl,model:bytes.slice(),attenuationLimit:6});
  let cpu=await makeCPU();if(cpu.frameLength!==480)throw Error('Tamaño de trama incompatible');
  let gpu:any=null,reason='CPU/WASM oficial';
  if(data.neuralMode!=='cpu'){const chosen=await chooseNeuralGPU(new URL('.',data.modelUrl).href,6,data.neuralMode,makeCPU,true);gpu=chosen.gpu;reason=gpu?chosen.reason:'CPU/WASM oficial (GPU no seleccionada)';}
  const port:MessagePort=data.port;let previous=-1,warmup=3,queue=Promise.resolve(),stopped=false;
  port.onmessage=({data:frame})=>{queue=queue.then(async()=>{
   if(stopped)return;
   if(frame.index!==previous+1){warmup=3;if(gpu)gpu.reset();else{cpu.destroy();cpu=await makeCPU();}}previous=frame.index;
   let wet:Float32Array;try{wet=gpu?await gpu.process(frame.samples):cpu.process(frame.samples);}catch(e){if(!gpu)throw e;await gpu.close().catch(()=>{});gpu=null;warmup=3;wet=cpu.process(frame.samples);self.postMessage({backend:'CPU/WASM oficial · recuperación GPU'});}
   if(warmup>0){warmup--;port.postMessage({index:-1});}else port.postMessage({index:frame.index-3,wet},[wet.buffer]);
  }).catch(()=>{stopped=true;self.postMessage('failed');port.close();});};
  self.postMessage({ready:true,backend:reason});
 }catch{self.postMessage('failed');}
};
