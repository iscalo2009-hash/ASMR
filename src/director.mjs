export function bound(v,lo,hi){return Math.min(hi,Math.max(lo,v))}

export function safePosition(p){
 const x=bound(Number.isFinite(p[0])?p[0]:0,-.9,.9),y=bound(Number.isFinite(p[1])?p[1]:0,-.5,.5),z=bound(Number.isFinite(p[2])?p[2]:-.3,-.9,.9);
 const r=Math.hypot(x,y,z);return r<1e-8?[0,0,-.115]:r<.115?[x*.115/r,y*.115/r,z*.115/r]:[x,y,z]
}

export function arcPosition(a,b,t,route=0){
 const polar=p=>{let r=Math.hypot(...p);return [r,Math.atan2(p[0],-p[2]),Math.asin(bound(p[1]/r,-1,1))]};
 const [r1,y1,e1]=polar(safePosition(a)),[r2,y2,e2]=polar(safePosition(b));
 let dy=Math.atan2(Math.sin(y2-y1),Math.cos(y2-y1));
 if(Math.abs(Math.abs(dy)-Math.PI)<.01&&route)dy=Math.abs(dy)*Math.sign(route);
 const q=bound(t,0,1),r=r1+(r2-r1)*q,y=y1+dy*q,e=e1+(e2-e1)*q;
 return safePosition([r*Math.cos(e)*Math.sin(y),r*Math.sin(e),-r*Math.cos(e)*Math.cos(y)])
}

export function smoothstep(t){const x=bound(t,0,1);return x*x*(3-2*x)}

export function organicOffset(t,amount,seed=0){
 const a=bound(amount,0,1);
 return [a*(.005*Math.sin(t*.57+seed)+.0025*Math.sin(t*1.37+.7+seed)+.001*Math.sin(t*2.31+seed*2)),a*(.0035*Math.sin(t*.39+seed)+.0013*Math.sin(t*1.13+2)),a*(.004*Math.sin(t*.67+seed*1.3)+.002*Math.cos(t*1.61+seed))];
}

export class Director{
 constructor(random=Math.random){this.random=random;this.mode='assisted';this.state='quiet';this.label='Asistido: tú eliges la posición';this.activity='unknown';this.quietSince=null;this.activeSince=null;this.lastActivity=-Infinity;this.since=0;this.wait=12;this.motion=null;this.hold=false;this.resumeAt=0;this.initiative=.5;this.proximity=.75;this.sideMemory=[];this.nextSide=-1;this.lastSample=null;this.lastTick=null;this.route=1;}
 setMode(mode,now){if(!['manual','assisted','auto'].includes(mode))return;this.mode=mode;this.motion=null;this.hold=false;this.state='quiet';this.since=now;this.quietSince=null;this.activeSince=null;this.activity='unknown';this.lastActivity=-Infinity;this.wait=this.dwell();this.label=mode==='auto'?'Esperando actividad y pausa':mode==='manual'?'Control manual':'Asistido: tú eliges la posición'}
 dwell(){return 9+(1-this.initiative)*15+this.random()*9}
 override(now){this.motion=null;this.hold=true;this.state='quiet';this.since=now;this.label='Control manual prioritario'}
 resume(now){this.setMode(this.mode,now)}
 observe(db,floor,now){if(!Number.isFinite(db)||!Number.isFinite(floor))return;this.lastSample=now;const high=Math.max(-85,floor+8),low=Math.max(-90,floor+3);
 if(db>=high){this.quietSince=null;if(this.activeSince===null)this.activeSince=now;if(now-this.activeSince>=.12){this.activity='active';this.lastActivity=now}}
 else if(db<=low){this.activeSince=null;if(this.quietSince===null)this.quietSince=now;if(now-this.quietSince>=.36)this.activity='quiet'}
 else{this.quietSince=null;this.activeSince=null;this.activity='unknown'}
 }
 begin(p,target,now,seconds,label,next='stay',route=0){this.motion={from:safePosition(p),to:safePosition(target),start:now,end:now+Math.max(.35,seconds),next,route};this.state='moving';this.label=label}
 tick(now,p,ready=true){
  if(this.motion){const m=this.motion,t=bound((now-m.start)/(m.end-m.start),0,1);const result=arcPosition(m.from,m.to,smoothstep(t),m.route);if(t>=1){this.motion=null;this.state=m.next;this.since=now;this.wait=this.dwell();this.label=m.next==='stay'?'Permanencia estable':m.next==='far'?'Pausa a distancia':'Posición alcanzada'}return result}
  if(this.mode!=='auto'||this.hold)return null;
  if(!ready||this.lastSample===null||now-this.lastSample>.6){this.label='Automático: necesita calibración y señal';return null}
  const enoughActivity=now-this.lastActivity<18,quiet=this.activity==='quiet'&&this.quietSince!==null&&now-this.quietSince>=.36;
  if(!enoughActivity||!quiet){this.label=this.state==='stay'?'Permanencia: conservando la frase':'Escuchando la grabación';return null}
  if(now-this.since<this.wait)return null;
  const r=Math.hypot(...p),side=p[0]<0?-1:1;
  if(this.state==='stay'||(this.state==='quiet'&&r<.24)){
    const target=safePosition(p.map(x=>x*.39/r));this.begin(p,target,now,2.1+this.random()*2,'Retirada progresiva','far');this.nextSide=side;return [...p]
  }
  let chosen=this.nextSide;
  if(this.sideMemory.length>=2&&this.sideMemory.slice(-2).every(s=>s===chosen))chosen=-chosen;
  else if(this.random()<.35+.25*this.initiative)chosen=-chosen;
  this.sideMemory.push(chosen);if(this.sideMemory.length>6)this.sideMemory.shift();this.nextSide=chosen;
  const distance=.135+(1-this.proximity)*.13+this.random()*.035;
  const target=[chosen*distance,(this.random()-.5)*.055,-.018-this.random()*.028];
  this.route=this.random()<.7?1:-1;this.begin(p,target,now,2.6+this.random()*2.4,'Acercamiento al oído '+(chosen<0?'izquierdo':'derecho'),'stay',this.route);return [...p]
 }
}
