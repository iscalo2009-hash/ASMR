
const families=[
['rain','Lluvia','Lluvia fina','rain',.45],['window','Lluvia','Lluvia sobre ventana','rain',.7],['storm','Lluvia','Lluvia intensa distante','rain',.9],
['stream','Agua','Arroyo tranquilo','water',.45],['drips','Agua','Gotas aisladas','drops',.45],['waves','Agua','Oleaje suave','waves',.55],
['breeze','Aire','Brisa nocturna','wind',.3],['gust','Aire','Viento entre hojas','wind',.65],['room','Ambientes','Habitación tranquila','room',.35],
['fire','Ambientes','Chimenea tenue','fire',.55],['paper','Texturas','Papel flexible','paper',.5],['fabric','Texturas','Tela suave en movimiento','fabric',.35],
['leaves','Naturaleza','Hojas secas suaves','paper',.65],['shore','Naturaleza','Costa distante','waves',.7],
['pink','Ruido suave','Ruido rosa','pink',.4],['brown','Ruido suave','Ruido marrón','brown',.35],['white','Ruido suave','Ruido blanco filtrado','white',.25],
['resonance','Ambientes','Resonancia cristalina','tone',.25],
['tapwood','Toquecitos','Toques en madera','tapwood',.38],['tapglass','Toquecitos','Toques de cristal','tapglass',.3],['tapplastic','Toquecitos','Toques en plástico','tapplastic',.36],['tapnail','Toquecitos','Toques de uñas','tapnail',.3],['tapceramic','Toquecitos','Toques en cerámica','tapceramic',.3],['tapsoft','Toquecitos','Toques con yemas','tapsoft',.3]
];
const variants=[['Suave',.55,.8],['Natural',1,1],['Distante',.8,.45],['Ligero',.7,1.3],['Oscuro',.85,.6],['Variable',1.15,.9]];
export const catalog=families.flatMap(([id,category,name,kind,intensity],i)=>variants.map(([label,weight,color],j)=>({id:id+'-'+j,category,name:name+' · '+label,kind,intensity:intensity*weight,color,seed:7919*(i+1)+101*j,duration:kind.startsWith('tap')?8:['drops','paper','fabric'].includes(kind)?12:30,loop:!kind.startsWith('tap')&&!['drops','paper','fabric'].includes(kind),origin:'Síntesis procedural local'})));
export function generateSound(item,rate=48000){
 let seed=item.seed>>>0;const rng=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};const n=Math.round(item.duration*rate),x=new Float32Array(n);let slow=0,fast=0,brown=0,env=0,phase=0,decay=0,freq=550,peak=0;
 const color=item.color,level=item.intensity;const k=item.kind;
 for(let i=0;i<n;i++){const t=i/rate,w=rng()*2-1;slow+=Math.min(.15,.0018*color)*(w-slow);fast+=Math.min(.85,.13*color)*(w-fast);brown=(brown+.021*w)/1.021;
 let v=0;
 if(k==='rain'){if(rng()<level*70/rate)env+=rng()*.28;env*=Math.exp(-1/(rate*.013));v=(w-fast)*.11+fast*.23+(w*.4+fast*.6)*env}
 else if(k==='water'){v=fast*(.6+.25*Math.sin(t*2.1)+.15*Math.sin(t*3.7))+slow*.4}
 else if(k==='waves'){v=(fast*.65+slow*1.4)*(.25+.75*(.5+.5*Math.sin(t*.65+Math.sin(t*.19))))}
 else if(k==='wind'){v=(slow*2.1+fast*.25)*(.4+.25*Math.sin(t*.77)+.25*Math.sin(t*.31))}
 else if(k==='drops'){if(i===Math.floor(rate*.25)||rng()<level*2.5/rate){env=.2+rng()*.6;freq=550+rng()*1400;phase=0}env*=Math.exp(-1/(rate*.075));phase+=2*Math.PI*freq/rate;freq*=.99998;v=env*(Math.sin(phase)*.6+fast*.3)}
 else if(k.startsWith('tap')){const base={tapwood:330,tapglass:1850,tapplastic:780,tapnail:2400,tapceramic:1150,tapsoft:160}[k];if(i===Math.floor(rate*.25)||rng()<level*5/rate){env=.18+rng()*.45;freq=base*(.85+rng()*.3);phase=0;decay=k==='tapglass'?.065:k==='tapceramic'?.036:.016;}env*=Math.exp(-1/(rate*Math.max(.008,decay)));phase+=2*Math.PI*freq/rate;v=env*(.58*Math.sin(phase)+.17*Math.sin(phase*1.72)+.25*(w-fast));}
 else if(k==='fire'){if(rng()<level*18/rate)env+=rng()*.6;env*=Math.exp(-1/(rate*.009));v=slow*.65+fast*.1+env*(w-fast)}
 else if(k==='paper'||k==='fabric'){if(i===Math.floor(rate*.25)||rng()<level*3/rate){env=.1+rng()*.4;decay=(k==='fabric'?.34:.12)+rng()*.35}env*=Math.exp(-1/(rate*Math.max(.02,decay)));v=env*(k==='fabric'?fast*.8+slow:((w-fast)*.6+fast*.5))}
 else if(k==='pink'){v=fast*.45+slow*1.65+brown*.45}
 else if(k==='brown'){v=brown*1.8+slow*.3}
 else if(k==='white'){v=w*.35+fast*.25}
 else if(k==='room'){v=slow*1.8+fast*.12}
 else if(k==='tone'){v=(Math.sin(t*2*Math.PI*174)+.25*Math.sin(t*2*Math.PI*261.3))*.07*(.5+.5*Math.sin(t*.4))}
 const fade=Math.min(1,i/(rate*.12),(n-1-i)/(rate*.12));x[i]=v*fade;peak=Math.max(peak,Math.abs(x[i]));
 }
 const gain=Math.min(1.8,.22/Math.max(.001,peak))*Math.min(1,level+.3);for(let i=0;i<n;i++)x[i]*=gain;
 // For loopable ambience, blend the tail into the start and remove the duplicated section.
 if(item.loop){const f=Math.min(Math.round(rate*.35),Math.floor(n/4));const out=x.slice(f);for(let i=0;i<f;i++){const q=i/Math.max(1,f-1);out[out.length-f+i]=x[n-f+i]*(1-q)+x[i]*q}return out}
 return x
}
