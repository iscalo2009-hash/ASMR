// Optional compute backend for offline binaural FIR. No external runtime or remote assets.
export function renderFIR(p){
 const out=new Float32Array(p.count*2),{input,coeff,params,taps}=p;
 for(let i=0;i<p.count;i++){const a=params[i*4],b=params[i*4+1],fade=params[i*4+2],gain=params[i*4+3];for(let c=0;c<2;c++){let x=0,y=0;for(let k=0;k<taps;k++){const v=input[i+taps-1-k];x+=v*coeff[(a*2+c)*taps+k];if(fade<1)y+=v*coeff[(b*2+c)*taps+k];}const v=(x*fade+y*(1-fade))*gain;out[i*2+c]=p.raw?v:Math.max(-1,Math.min(1,v));}}return out;
}
const SHADER=`
struct Config { count:u32, taps:u32, padding0:u32, padding1:u32 }
@group(0) @binding(0) var<storage,read> samples:array<f32>;
@group(0) @binding(1) var<storage,read> coeffs:array<f32>;
@group(0) @binding(2) var<storage,read> params:array<vec4<f32>>;
@group(0) @binding(3) var<storage,read_write> result:array<f32>;
@group(0) @binding(4) var<uniform> cfg:Config;
@compute @workgroup_size(128)
fn main(@builtin(global_invocation_id) id:vec3<u32>){
 let j=id.x; if(j>=cfg.count*2u){return;}let i=j/2u;let c=j%2u;let p=params[i];
 let a=(u32(p.x)*2u+c)*cfg.taps;let b=(u32(p.y)*2u+c)*cfg.taps;
 var x=0.0;var y=0.0;for(var k=0u;k<cfg.taps;k++){let v=samples[i+cfg.taps-1u-k];x+=v*coeffs[a+k];if(p.z<1.0){y+=v*coeffs[b+k];}}
 let v=(x*p.z+y*(1.0-p.z))*p.w;result[j]=select(clamp(v,-1.0,1.0),v,cfg.padding0==1u);
}`;
export class GPUFIR{
 constructor(device,pipeline){this.device=device;this.pipeline=pipeline;this.lost=false;device.lost.then(()=>{this.lost=true;});}
 static async create(){
  if(!globalThis.navigator?.gpu)throw Error('WebGPU no disponible');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});if(!adapter||adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)throw Error('No hay adaptador GPU físico');
  const device=await adapter.requestDevice();try{const module=device.createShaderModule({code:SHADER});const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});return new GPUFIR(device,pipeline);}catch(e){device.destroy();throw e;}
 }
 async render(p){
  if(this.lost)throw Error('GPU desconectada');const d=this.device,U=GPUBufferUsage,bufs=[];
  function create(size,usage){const b=d.createBuffer({size,usage});bufs.push(b);return b;}
  function upload(a,usage){const b=create(a.byteLength,usage|U.COPY_DST);d.queue.writeBuffer(b,0,a);return b;}
  try{
   const input=upload(p.input,U.STORAGE),coef=upload(p.coeff,U.STORAGE),params=upload(p.params,U.STORAGE),cfg=upload(new Uint32Array([p.count,p.taps,p.raw?1:0,0]),U.UNIFORM),out=create(p.count*8,U.STORAGE|U.COPY_SRC),read=create(p.count*8,U.COPY_DST|U.MAP_READ);
   const bind=d.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[input,coef,params,out,cfg].map((buffer,binding)=>({binding,resource:{buffer}}))});
   const enc=d.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(this.pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(p.count*2/128));pass.end();enc.copyBufferToBuffer(out,0,read,0,p.count*8);d.queue.submit([enc.finish()]);
   let timer;try{await Promise.race([read.mapAsync(GPUMapMode.READ),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('GPU sin respuesta')),15000);})]);}finally{clearTimeout(timer);}
   const result=new Float32Array(read.getMappedRange()).slice();read.unmap();if(result.some(x=>!Number.isFinite(x)))throw Error('Salida GPU inválida');return result;
  }finally{for(const b of bufs)b.destroy();}
 }
 close(){this.device.destroy();this.lost=true;}
}
export async function selectGPU(taps,onStatus){
 let gpu;try{
  gpu=await GPUFIR.create();const count=48000,input=Float32Array.from({length:count+taps-1},(_,i)=>.05*Math.sin(i*.81)),coeff=Float32Array.from({length:4*taps},(_,i)=>Math.sin(i*.23)*Math.exp(-(i%taps)/Math.max(1,taps*.15))*.03),params=new Float32Array(count*4);
  for(let i=0;i<count;i++){params[i*4]=1;params[i*4+1]=0;params[i*4+2]=i/count;params[i*4+3]=.7;}
  const p={input,coeff,params,taps,count};let t=performance.now();const cpu=renderFIR(p);const cpuMs=performance.now()-t;await gpu.render(p);t=performance.now();const actual=await gpu.render(p),gpuMs=performance.now()-t;let max=0;for(let i=0;i<cpu.length;i++)max=Math.max(max,Math.abs(cpu[i]-actual[i]));
  if(max>2e-5||gpuMs>=cpuMs*.95)throw Error('GPU no supera referencia CPU');
  onStatus?.('WebGPU FIR · '+gpuMs.toFixed(1)+' ms frente a '+cpuMs.toFixed(1)+' ms CPU');return gpu;
 }catch(e){gpu?.close();onStatus?.('FIR CPU · '+String(e));return null;}
}
