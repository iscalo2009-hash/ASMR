import React,{useState} from 'react';
import {takeRanges,takeSelection} from './takes.mjs';
import type {Edit,Project} from './project-api';
const uid=()=>crypto.randomUUID?.()??('take-'+Date.now()+'-'+Math.random().toString(36).slice(2));
export default function TakeReview({project,edit,apply,seek,busy}:{project:Project;edit:Edit;apply:(e:Edit)=>void;seek:(frame:number)=>void;busy:boolean}){
 const rows=takeRanges(project.events,project.recording.frames,project.recording.rate),groups=Array.from(new Set(rows.map(t=>t.group)));
 const [choices,setChoices]=useState<Record<string,string>>(()=>Object.fromEntries(groups.map(g=>[g,rows.filter(t=>t.group===g&&t.accepted).at(-1)?.id??''])));
 const [confirm,setConfirm]=useState(false);
 if(!rows.length)return null;
 function useChoices(){const voice=takeSelection(project.recording.frames,rows,choices,uid);apply({...edit,voice,binaural:voice.map(c=>({...c,id:uid()}))});setConfirm(false)}
 return <section className="take-review"><h2>Retomas grabadas</h2>{groups.map(g=>{const takes=rows.filter(t=>t.group===g);return <div key={g} className="take-group"><strong>{takes[0].label}</strong><select value={choices[g]??''} disabled={busy} onChange={e=>{setChoices(v=>({...v,[g]:e.target.value}));setConfirm(false)}}><option value="">Conservar todos los intentos</option>{takes.map((t,i)=><option key={t.id} value={t.id}>Intento {i+1} · {((t.end-t.start)/project.recording.rate).toFixed(1)} s{t.accepted?' · aceptado':''}</option>)}</select>{takes.map((t,i)=><button key={t.id} disabled={busy} onClick={()=>seek(t.start)}>Ir al intento {i+1}</button>)}</div>})}<p>Selecciona un intento por fragmento. Se conservará el resto de la sesión y se excluirán los intentos no elegidos de las dos pistas base. Los archivos originales no cambian. Esto reconstruye las listas de clips desde el original, reemplazando la edición actual; puedes deshacerlo.</p>{confirm?<div className="quick"><button disabled={busy} onClick={useChoices}>Confirmar nueva edición</button><button onClick={()=>setConfirm(false)}>Cancelar</button></div>:<button disabled={busy||!Object.values(choices).some(Boolean)} onClick={()=>setConfirm(true)}>Aplicar selección de tomas</button>}</section>
}
