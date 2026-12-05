// Takes are contiguous source ranges; choosing a replacement only changes clip references.
export function takeRanges(events,frames,rate){
 const rows=[];let active=null;
 for(const e of events){if(e.type!=='take-start'&&e.type!=='take-end')continue;if(!Number.isFinite(e.time)||typeof e.takeId!=='string'||typeof e.group!=='string')continue;
  const at=Math.max(0,Math.min(frames,Math.round(e.time*rate)));
  if(e.type==='take-start'){if(active&&at>active.start)rows.push({...active,end:at,accepted:false});active={id:e.takeId,group:e.group,label:String(e.label||'Fragmento').slice(0,120),start:at};}
  else if(active&&active.id===e.takeId&&active.group===e.group){if(at>active.start)rows.push({...active,end:at,accepted:e.accepted===true});active=null;}
 }
 if(active&&frames>active.start)rows.push({...active,end:frames,accepted:false});return rows;
}
export function takeSelection(frames,takes,choice,id){
 const groups=new Map();for(const t of takes){if(!groups.has(t.group))groups.set(t.group,[]);groups.get(t.group).push(t);}
 const remove=[];for(const [group,rows] of groups){const selected=choice[group];if(!rows.some(t=>t.id===selected))continue;for(const t of rows)if(t.id!==selected)remove.push([t.start,t.end]);}
 remove.sort((a,b)=>a[0]-b[0]);let at=0;const out=[];
 function add(start,end){if(end>start)out.push({id:id(),start,end,gain:1,fade_in:0,fade_out:0});}
 for(const [a,b] of remove){if(a>at)add(at,a);at=Math.max(at,b);}add(at,frames);return out;
}
