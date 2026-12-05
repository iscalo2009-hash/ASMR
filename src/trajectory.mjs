import {safePosition,arcPosition,smoothstep,bound} from './director.mjs';
const finite=(x,f)=>Number.isFinite(x)?x:f;
const point=(p)=>({position:safePosition(Array.isArray(p?.position)&&p.position.length===3?p.position:[0,0,-.3]),travel:bound(finite(p?.travel,2),.4,120),hold:bound(finite(p?.hold,1),0,300),ease:['smooth','linear','soft'].includes(p?.ease)?p.ease:'smooth',route:p?.route===-1?-1:p?.route===1?1:0});
export function normalizePath(p){return {name:String(p?.name||'Mi trayectoria').slice(0,80),mode:['once','loop','pingpong'].includes(p?.mode)?p.mode:'once',speed:bound(finite(p?.speed,1),.25,3),points:(Array.isArray(p?.points)?p.points:[]).slice(0,64).map(point)};}
const pt=(x,y,z,travel=2,hold=1,ease='smooth')=>({position:[x,y,z],travel,hold,ease,route:0});
export const pathPresets=[
 {name:'Atención alternada',mode:'loop',speed:1,points:[pt(-.19,0,-.03,3,8),pt(0,0,-.42,3,2),pt(.19,0,-.03,3,8),pt(0,0,-.42,3,2)]},
 {name:'Órbita lenta',mode:'loop',speed:1,points:[pt(0,0,-.4,3,0,'linear'),pt(.4,0,0,4,0,'linear'),pt(0,0,.4,4,0,'linear'),pt(-.4,0,0,4,0,'linear')]},
 {name:'Arrullo y retirada',mode:'pingpong',speed:1,points:[pt(-.22,.03,-.08,3,10),pt(-.36,.08,-.25,4,3),pt(0,.06,-.55,4,3)]},
 {name:'Acercamiento gradual',mode:'once',speed:1,points:[pt(0,0,-.55,3,2),pt(-.32,0,-.25,4,1),pt(-.16,0,-.025,4,12)]}
].map(normalizePath);
function ease(t,kind){return kind==='linear'?t:kind==='soft'?t*t*t*(t*(t*6-15)+10):smoothstep(t)}
function leg(from,to,p,reverse=false){return {from,to,travel:p.travel,hold:p.hold,ease:p.ease,route:reverse?-p.route:p.route};}
function span(legs){return legs.reduce((n,l)=>n+l.travel+l.hold,0)}
export function compilePath(p,origin){const path=normalizePath(p),points=path.points;if(!points.length)throw Error('Añade al menos un punto');const first=points[0],entry=leg(safePosition(origin),first.position,first),forward=[];for(let i=1;i<points.length;i++)forward.push(leg(points[i-1].position,points[i].position,points[i]));
 let cycle=forward.slice();if(path.mode==='loop')cycle.push(leg(points.at(-1).position,first.position,first));if(path.mode==='pingpong'){for(let i=points.length-1;i>0;i--){const dest=points[i-1],src=points[i];cycle.push(leg(src.position,dest.position,{...src,hold:dest.hold},true));}if(!cycle.length)cycle=[leg(first.position,first.position,first)];}
 return {path,entry,forward,cycle,entryTime:entry.travel+entry.hold,cycleTime:span(cycle),onceTime:entry.travel+entry.hold+span(forward)};
}
function sampleLeg(l,t){if(t>=l.travel)return {position:l.to.slice(),holding:true};return {position:arcPosition(l.from,l.to,ease(bound(t/l.travel,0,1),l.ease),l.route),holding:false};}
function sampleLegs(legs,t){for(let i=0;i<legs.length;i++){const l=legs[i],n=l.travel+l.hold;if(t<n)return {...sampleLeg(l,t),leg:i};t-=n;}const l=legs.at(-1);return l?{position:l.to.slice(),holding:true,leg:legs.length-1}:null;}
export function samplePath(c,seconds){const t=Math.max(0,finite(seconds,0))*c.path.speed;if(t<c.entryTime)return {...sampleLeg(c.entry,t),done:false,phase:'entry',progress:t/c.onceTime};const r=t-c.entryTime;if(c.path.mode==='once'){if(t>=c.onceTime)return {position:c.path.points.at(-1).position.slice(),holding:true,done:true,phase:'end',progress:1};return {...sampleLegs(c.forward,r),done:false,phase:'path',progress:t/c.onceTime};}const pos=r%Math.max(.4,c.cycleTime);return {...sampleLegs(c.cycle,pos),done:false,phase:'cycle',progress:pos/Math.max(.4,c.cycleTime)};}
export function previewPath(p){const q=normalizePath(p);if(!q.points.length)return [];const c=compilePath(q,q.points[0].position),legs=q.mode==='once'?c.forward:c.cycle;const result=[q.points[0].position];for(const l of legs)for(let i=1;i<=24;i++)result.push(arcPosition(l.from,l.to,i/24,l.route));return result;}
