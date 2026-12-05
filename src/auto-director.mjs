import {arcPosition} from './director.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const gain=d=>10**(d/20);
function quantile(hist,n,q){let s=0;for(let i=0;i<hist.length;i++){s+=hist[i];if(s>=Math.max(1,Math.ceil(n*q)))return i-140}return -80}
const bin=x=>clamp(Math.round(x)+140,0,140);
export function autoPlan(info,seed=1){
 const a=info.features,n=a.length;if(!n)throw Error('Audio vacío');const g=new Int32Array(141);for(const f of a)g[bin(f.db)]++;
 const median=quantile(g,n,.5),globalLow=quantile(g,n,.1),loud=info.rms>-32,target=loud?-27:-29,maxGain=clamp(target-median+4,6,loud?14:29);
 const hist=new Int32Array(141),types=new Uint8Array(n),desired=new Float32Array(n),tone=new Float32Array(n),warm=new Float32Array(n),localHigh=new Float32Array(n);
 let left=0,right=0;for(let i=0;i<n;i++){while(right<Math.min(n,i+151))hist[bin(a[right++].db)]++;while(left<Math.max(0,i-150))hist[bin(a[left++].db)]--;const q=quantile(hist,right-left,.15),hi=quantile(hist,right-left,.85),low=Math.min(globalLow+16,q,hi-18),x=a[i];localHigh[i]=hi;types[i]=x.db<low+5?0:x.crest>11&&x.concentration>4.4&&x.db>low+10?3:x.db<hi-5||x.detail>.12?1:2;
 const audible=clamp((x.db-Math.min(q+7,hi-18))/15,0,1),base=clamp(target-hi,-9,maxGain),contrast=clamp((hi-x.db-6)*.36,0,Math.min(10,maxGain));desired[i]=clamp(Math.min(base+audible*contrast-(1-audible)*Math.min(5,Math.max(0,base+2)),-8-x.peakDb),-20,maxGain);
 tone[i]=types[i]&&x.detail>.12&&x.db>hi-6?clamp((x.detail-.12)*4,0,2.5):0;warm[i]=types[i]&&types[i]!==3?clamp((.12-x.detail)*8,0,.85):0;
 }
 // Content-conditioned, seeded varied anchors with recency and transition penalties.
 let rng=seed>>>0||1;const rand=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return(rng>>>0)/4294967296};
 const anchors=[[-75,0],[-58,12],[-88,-8],[-35,20],[0,0],[38,-12],[61,15],[83,0],[70,-18],[-15,-12],[19,14],[-112,8],[112,-8]];
 const history=[],transitions=new Set(),events=[],positions=new Float32Array(n*3),gainDb=new Float32Array(n),soften=new Float32Array(n),warmth=new Float32Array(n),counts=[0,0,0,0];let at=4,prevType=0,dwell=35,stable=0,quiet=0,move=0,current=[0,0,-.32],goal=current.slice(),start=current.slice(),from=0,until=0,rad=.32,gd=desired[0],sd=0,wd=0;
 const polar=(anchor,r)=>{const [az,el]=anchors[anchor].map(v=>v*Math.PI/180);return [r*Math.cos(el)*Math.sin(az),r*Math.sin(el),-r*Math.cos(el)*Math.cos(az)]};
 const choose=(t,i)=>{const candidates=anchors.map(([az,el],j)=>{const key=at+':'+j,rec=history.lastIndexOf(j),recent=rec<0?0:Math.max(0,6-(history.length-rec))*3;const turn=Math.abs(Math.atan2(Math.sin((az-anchors[at][0])*Math.PI/180),Math.cos((az-anchors[at][0])*Math.PI/180)))*180/Math.PI;const suitable=t===1?Math.abs(az)>50?5:0:t===3?Math.abs(az)<50?4:0:2;return {j,score:suitable+rand()*3-recent-(transitions.has(key)?8:0)-(turn>120?3:0)-(j===at?100:0)-(Math.abs(az)>100?2:0)}}).sort((a,b)=>b.score-a.score);return candidates[0].j;};
 const realStereo=info.sideRatio>-18;const narrowStereo=info.sideRatio>-35&&!realStereo;
 for(let i=0;i<n;i++){const t=types[i];counts[t]++;stable++;quiet=t===0?quiet+1:0;let ahead=t;for(let k=i+1;k<Math.min(n,i+7);k++)if(types[k]){ahead=types[k];break}
 const sustainedChange=t&&prevType&&t!==prevType&&Array.from(types.subarray(i,Math.min(n,i+10))).filter(x=>x===t).length>=7;
 if(!realStereo&&stable>=dwell&&i>=until&&((quiet>=3&&ahead)||(sustainedChange&&stable>=60))){const next=choose(ahead||t,i);transitions.add(at+':'+next);history.push(at);if(history.length>10)history.shift();at=next;start=current.slice();from=i;until=i+Math.round(10+rand()*13);dwell=Math.round(40+rand()*50);stable=0;move++;}
 let desiredRad=t===1?.145:t===2?.24:t===3?.43:rad;for(let k=i;k<Math.min(n,i+5);k++)if(types[k]===3)desiredRad=Math.max(desiredRad,.35);rad+=clamp((desiredRad-rad)*.15,-.012,.022);goal=polar(at,rad);const u=clamp((i-from)/Math.max(1,until-from),0,1);current=i<until?arcPosition(start,goal,u*u*(3-2*u)):arcPosition(current,goal,.22);positions.set(current,i*3);
 let v=desired[i];for(let k=i+1;k<Math.min(n,i+5);k++)v=Math.min(v,desired[k]+(k-i)*1.8);gd+=(v-gd)*(v<gd?.52:.10);sd+=(tone[i]-sd)*.24;wd+=(warm[i]-wd)*.16;gainDb[i]=gd;soften[i]=sd;warmth[i]=wd;
 if(!realStereo)events.push({id:'mic',time:i*.2,position:current.slice(),volume:1,detail:0});prevType=t;
 }
 return {events,gainDb,soften,warmth,types,counts,moves:move,realStereo,narrowStereo,median,maxGain,rate:info.rate};
}
export function valueAt(a,t){const x=clamp(t*5,0,a.length-1),i=Math.floor(x);return a[i]+(a[Math.min(a.length-1,i+1)]-a[i])*(x-i)}
export class AutoShape{
 constructor(plan){this.p=plan;this.at=0;this.hp=[0,0];this.last=[0,0];this.lo=[0,0];this.hi=[0,0];this.a=Math.exp(-2*Math.PI*42/plan.rate);this.b=1-Math.exp(-2*Math.PI*400/plan.rate);this.c=1-Math.exp(-2*Math.PI*6000/plan.rate);}
 push(stereo){const n=stereo.length/2,mid=new Float32Array(n),side=new Float32Array(n);let g=1,w=0,s=0;for(let i=0;i<n;i++,this.at++){if(i%32===0){const t=this.at/this.p.rate;g=gain(valueAt(this.p.gainDb,t));w=gain(valueAt(this.p.warmth,t))-1;s=1-gain(-valueAt(this.p.soften,t))}const out=this.out??(this.out=[0,0]);for(let c=0;c<2;c++){const x=stereo[i*2+c],h=x-this.last[c]+this.a*this.hp[c];this.last[c]=x;this.hp[c]=h;this.lo[c]+=this.b*(h-this.lo[c]);this.hi[c]+=this.c*(h-this.hi[c]);out[c]=(h+w*this.lo[c]-s*(h-this.hi[c]))*g;}mid[i]=(out[0]+out[1])*.5;side[i]=(out[0]-out[1])*.5;}return {mid,side}}
}
export class LinkedLimiter{
 constructor(rate){this.g=1;this.release=1-Math.exp(-1/(rate*.18))}
 push(x){const ceiling=10**(-3/20);for(let i=0;i<x.length;i+=2){const peak=Math.max(Math.abs(x[i]),Math.abs(x[i+1])),need=Math.min(1,ceiling/Math.max(1e-9,peak));this.g=Math.min(need,this.g+(1-this.g)*this.release);x[i]*=this.g;x[i+1]*=this.g;}return x}
}
