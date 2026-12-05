export const lanes=['voice','binaural'];
export const length=c=>c.end-c.start;
export const duration=clips=>clips.reduce((s,c)=>s+length(c),0);
export const newClip=(id,start,end)=>({id,start,end,gain:1,fade_in:0,fade_out:0});
export const freshEdit=(frames)=>({version:1,name:'Nueva sesión',voice:frames?[newClip('voice-0',0,frames)]:[],binaural:frames?[newClip('mix-0',0,frames)]:[]});
export function locate(clips,frame){let at=0;for(let i=0;i<clips.length;i++){let n=length(clips[i]);if(frame>=at&&frame<at+n)return {index:i,offset:frame-at,at};at+=n;}return null;}
export function splitAt(clips,frame,id){const p=locate(clips,frame);if(!p||p.offset<=0)return clips;const c=clips[p.index],n=length(c);const a={...c,end:c.start+p.offset,fade_in:Math.min(c.fade_in,p.offset),fade_out:0},b={...c,id,start:c.start+p.offset,fade_in:0,fade_out:Math.min(c.fade_out,n-p.offset)};return [...clips.slice(0,p.index),a,b,...clips.slice(p.index+1)];}
export function removeRange(clips,start,end,id){if(end<=start)return clips;let at=0,out=[];for(const c of clips){const n=length(c),a=Math.max(0,Math.min(n,start-at)),b=Math.max(0,Math.min(n,end-at));if(b<=a)out.push(c);else{if(a>0)out.push({...c,end:c.start+a,fade_in:Math.min(c.fade_in,a),fade_out:0});if(b<n)out.push({...c,id:a>0?id():c.id,start:c.start+b,fade_in:0,fade_out:Math.min(c.fade_out,n-b)});}at+=n;}return out;}
export function updateClip(clips,id,patch){return clips.map(c=>{if(c.id!==id)return c;const n=length(c),v={...c,...patch};v.gain=Math.max(0,Math.min(2,v.gain));v.fade_in=Math.max(0,Math.min(n,Math.round(v.fade_in)));v.fade_out=Math.max(0,Math.min(n,Math.round(v.fade_out)));return v;});}
export function moveClip(clips,id,delta){const i=clips.findIndex(c=>c.id===id),j=i+delta;if(i<0||j<0||j>=clips.length)return clips;const v=clips.slice();[v[i],v[j]]=[v[j],v[i]];return v;}

// Timeline uses a single common frame scale. Clip moves reorder a ripple lane.
export function reorderAt(clips,id,frame){const i=clips.findIndex(c=>c.id===id);if(i<0)return clips;let at=0,target=0;for(const c of clips){const n=length(c);if(c.id!==id&&frame>=at+n/2)target++;at+=n;}const out=clips.filter(c=>c.id!==id);out.splice(target,0,clips[i]);return out.every((c,j)=>c===clips[j])?clips:out;}
export function trimClip(clips,id,side,delta,sourceFrames){return clips.map(c=>{if(c.id!==id)return c;const v={...c};if(side==='start')v.start=Math.max(0,Math.min(c.end-1,c.start+Math.round(delta)));else v.end=Math.max(c.start+1,Math.min(sourceFrames,c.end+Math.round(delta)));const n=length(v);v.fade_in=Math.min(v.fade_in,n);v.fade_out=Math.min(v.fade_out,n);return v;});}
export function fadeClip(clips,id,side,frames){return updateClip(clips,id,{[side==='in'?'fade_in':'fade_out']:frames});}
