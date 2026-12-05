// One continuous mono stream. DF3 delay verified by the actual WASM correlation test.
export const HOP=480, DELAY=3;
export class OfflineDF{
 constructor(model,amount=.85,protect=.9){this.model=model;this.amount=Math.max(0,Math.min(1,amount));this.protect=Math.max(0,Math.min(1,protect));this.queue=[];this.carry=new Float32Array(0);this.total=0;this.emitted=0;this.previous=0;this.slow=0;this.mix=0;this.closed=false;}
 frame(input,out,valid=HOP){
  const dry=input.slice();const wet=this.model.process(input);this.emit(dry,wet,out,valid);
 }
 emit(dry,wet,out,valid=HOP){
  this.queue.push({dry,valid});
  if(this.queue.length<=DELAY)return;
  const {dry:original,valid:n}=this.queue.shift();
  let p=0;for(let i=0;i<n;i++)p+=original[i]**2;p/=Math.max(1,n);
  this.slow+=(p-this.slow)*.025;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const target=this.amount*(1-.55*this.protect*Math.max(clamp((p/(this.previous+1e-10)-1.5)/4),clamp((p/(this.slow+1e-10)-1.1)/2)));
  this.previous=p;
  for(let i=0;i<n;i++){this.mix+=(target-this.mix)*.004;const v=Number.isFinite(wet[i])?original[i]+this.mix*(wet[i]-original[i]):original[i];out.push(Math.max(-1,Math.min(1,v)));}this.emitted+=n;
 }
 push(samples){
  if(this.closed)throw Error('Flujo cerrado');this.total+=samples.length;
  const x=new Float32Array(this.carry.length+samples.length);x.set(this.carry);x.set(samples,this.carry.length);
  const out=[];let i=0;for(;i+HOP<=x.length;i+=HOP)this.frame(x.slice(i,i+HOP),out);
  this.carry=x.slice(i);return Float32Array.from(out);
 }
 finish(){
  if(this.closed)throw Error('Flujo cerrado');this.closed=true;const out=[];
  if(this.carry.length){const x=new Float32Array(HOP);x.set(this.carry);this.frame(x,out,this.carry.length);}
  for(let j=0;j<DELAY;j++)this.frame(new Float32Array(HOP),out,0);
  if(this.total!==this.emitted)throw Error('Duración de salida incorrecta');return Float32Array.from(out);
 }
}
export function matchLevels(a,b){
 if(!a.length||a.length!==b.length)throw Error('Comparación inválida');
 let ea=0,eb=0,pa=0,pb=0;
 for(let i=0;i<a.length;i++){ea+=a[i]**2;eb+=b[i]**2;pa=Math.max(pa,Math.abs(a[i]));pb=Math.max(pb,Math.abs(b[i]));}
 const ga=1,gb=eb>1e-12?Math.max(.25,Math.min(4,Math.sqrt(ea/eb))):1;
 const scale=Math.min(1,.8/Math.max(1e-12,pa*ga,pb*gb));
 return {a:Float32Array.from(a,x=>x*ga*scale),b:Float32Array.from(b,x=>x*gb*scale),gainDb:20*Math.log10(gb)};
}

export class AsyncOfflineDF extends OfflineDF{
 async frameAsync(input,out,valid=HOP){const dry=input.slice(),wet=await this.model.process(input);this.emit(dry,wet,out,valid);}
 async push(samples){if(this.closed)throw Error('Flujo cerrado');this.total+=samples.length;const x=new Float32Array(this.carry.length+samples.length);x.set(this.carry);x.set(samples,this.carry.length);const out=[];let i=0;for(;i+HOP<=x.length;i+=HOP)await this.frameAsync(x.slice(i,i+HOP),out);this.carry=x.slice(i);return Float32Array.from(out);}
 async finish(){if(this.closed)throw Error('Flujo cerrado');this.closed=true;const out=[];if(this.carry.length){const x=new Float32Array(HOP);x.set(this.carry);await this.frameAsync(x,out,this.carry.length);}for(let j=0;j<DELAY;j++)await this.frameAsync(new Float32Array(HOP),out,0);if(this.total!==this.emitted)throw Error('Duración de salida incorrecta');return Float32Array.from(out);}
}
