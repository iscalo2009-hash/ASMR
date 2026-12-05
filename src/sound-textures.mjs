// Assemble longer, repeatable textures from real short recordings.
// Deterministic variation, small gaps and tapered edges. No invented real recordings.
export function buildTexture(clips,rate,seconds=45,seed=9837,kind='texture',rhythm='natural'){
 if(!Number.isInteger(rate)||rate<8000||rate>192000||!clips.length)throw Error('No hay muestras válidas');
 const n=Math.round(rate*Math.max(10,Math.min(90,seconds))),out=new Float32Array(n),valid=clips.filter(x=>x.length>=rate*.025&&x.every(Number.isFinite)&&x.some(v=>Math.abs(v)>1e-5));if(!valid.length)throw Error('Muestras silenciosas');
 let rng=seed>>>0||1;const random=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return(rng>>>0)/4294967296};
 const tap=kind==='Toquecitos',order=valid.map((_,i)=>i);let last=-1,pos=0;
 function choose(){let i=Math.floor(random()*order.length);if(order.length>1&&i===last)i=(i+1)%order.length;last=i;return valid[i]}
 while(pos<n){const src=choose(),speed=.93+.14*random(),len=Math.max(1,Math.min(Math.ceil(src.length/speed),rate*12)),fade=Math.max(1,Math.min(Math.floor(rate*.012),Math.floor(len/4)));let peak=0;for(const v of src)peak=Math.max(peak,Math.abs(v));const gain=Math.min(6,.32/Math.max(.001,peak))*(.78+.22*random());
  for(let i=0;i<len&&pos+i<n;i++){const x=i*speed,j=Math.min(src.length-1,Math.floor(x)),a=x-j,v=src[j]*(1-a)+src[Math.min(src.length-1,j+1)]*a;out[pos+i]+=v*gain*Math.min(1,i/fade,(len-1-i)/fade);}
  const gap=tap?(rhythm==='slow'?.45+random()*.65:rhythm==='fast'?.045+random()*.16:.16+random()*.48):-.035+random()*.18;pos+=Math.max(Math.round(rate*.08),len+Math.round(rate*gap));
 }
 let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));const gain=Math.min(1,.42/Math.max(.001,peak));const edge=Math.round(rate*.025);for(let i=0;i<n;i++)out[i]*=gain*Math.min(1,i/edge,(n-1-i)/edge);return out;
}
export function textureGroups(items){const m=new Map();for(const item of items){const name=item.name.split(' · ')[0];const key=item.category+'|'+name;const g=m.get(key)??{id:'texture-'+item.id,name:name+' · continuo',category:item.category,duration:45,loop:true,origin:'Secuencia de grabaciones reales CC0',members:[]};g.members.push(item);m.set(key,g)}return Array.from(m.values()).filter(g=>g.members.length>=1).flatMap(g=>g.category==='Toquecitos'?[g,{...g,id:g.id+'-slow',name:g.name.replace('continuo','lento'),duration:60,rhythm:'slow'},{...g,id:g.id+'-fast',name:g.name.replace('continuo','rápido'),duration:60,rhythm:'fast'}]:[g]);}

export function seamlessLoop(input,rate){const f=Math.min(Math.round(rate*1.5),Math.floor(input.length/4));if(f<2)return Float32Array.from(input);const out=input.slice(f);for(let i=0;i<f;i++){const t=i/(f-1),w=.5-.5*Math.cos(Math.PI*t);out[out.length-f+i]=input[input.length-f+i]*(1-w)+input[i]*w;}return out;}
