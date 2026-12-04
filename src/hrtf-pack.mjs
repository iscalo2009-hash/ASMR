
export function parsePack(buffer){
 const view=new DataView(buffer);if(buffer.byteLength<12||view.getUint32(0,true)!==0x31524648)throw Error('Paquete HRF1 inválido');
 const bytes=view.getUint32(4,true);if(bytes<2||bytes>1e6||8+bytes>buffer.byteLength)throw Error('Cabecera inválida');
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,bytes)));
 const {rate,taps,count}=meta;if(!Number.isInteger(rate)||rate<16000||rate>192000||!Number.isInteger(taps)||taps<16||taps>4096||!Number.isInteger(count)||count<1||count>20000)throw Error('Dimensiones no admitidas');
 const start=8+bytes;if(buffer.byteLength!==start+count*(12+8*taps))throw Error('Tamaño incorrecto');
 const positions=new Float32Array(count*3),ir=new Float32Array(count*2*taps);let o=start;
 for(let j=0;j<count;j++){for(let k=0;k<3;k++){const x=view.getFloat32(o,true);o+=4;if(!Number.isFinite(x))throw Error('Posición inválida');positions[j*3+k]=x}const rr=Math.hypot(...positions.subarray(j*3,j*3+3));if(rr<.05||rr>10)throw Error('Distancia inválida');for(let k=0;k<2*taps;k++){const x=view.getFloat32(o,true);o+=4;if(!Number.isFinite(x)||Math.abs(x)>8)throw Error('Respuesta inválida');ir[j*2*taps+k]=x}}
 return {rate,taps,count,positions,ir,meta};
}
export function nearest(pack,p){let best=-1,cost=Infinity;const r=Math.max(.001,Math.hypot(...p));for(let j=0;j<pack.count;j++){const a=pack.positions[j*3],b=pack.positions[j*3+1],c=pack.positions[j*3+2],d=Math.hypot(a,b,c);const angle=1-Math.max(-1,Math.min(1,(a*p[0]+b*p[1]+c*p[2])/(r*d)));const k=2*angle+.35*Math.log(d/r)**2;if(k<cost){cost=k;best=j}}return best}
export function resampleIR(x,from,to){if(from===to)return Float32Array.from(x);const ratio=to/from,y=new Float32Array(Math.ceil(x.length*ratio)),cut=Math.min(1,ratio);for(let i=0;i<y.length;i++){const t=i/ratio,b=Math.floor(t);let sum=0;for(let k=b-16;k<=b+16;k++){if(k<0||k>=x.length)continue;const d=t-k;if(Math.abs(d)>16)continue;const z=Math.PI*d*cut,w=(.5+.5*Math.cos(Math.PI*d/16))*(Math.abs(z)<1e-9?1:Math.sin(z)/z)*cut;sum+=x[k]*w}y[i]=sum/ratio}return y}
