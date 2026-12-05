import React,{useEffect,useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import type {RecordingInfo} from './disk-recorder';
import {ProjectPlayer} from './project-player';
import {freshEdit} from './editor-model.mjs';
type Stem={slot:number;name:string;startFrame:number};
type Level={slot:number;gain:number};
export default function StemMixer({info,stopOther,report}:{info:RecordingInfo;stopOther:()=>void;report:(s:string)=>void}){
 const [stems,setStems]=useState<Stem[]>([]),[levels,setLevels]=useState<Record<number,number>>({}),[muted,setMuted]=useState<number[]>([]),[solo,setSolo]=useState<number|null>(null),[position,setPosition]=useState(0),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const player=useRef(new ProjectPlayer()).current;
 function stop(){player.stop();setPlaying(false)}
 useEffect(()=>{let active=true;invoke<Stem[]>('project_stems',{id:info.id}).then(s=>{if(!active)return;setStems(s);setLevels(Object.fromEntries(s.map(x=>[x.slot,1])));}).catch(e=>{if(active)setStatus(String(e))});return()=>{active=false;player.stop()}},[info.id]);
 const current=():Level[]=>stems.map(s=>({slot:s.slot,gain:muted.includes(s.slot)||(solo!==null&&solo!==s.slot)?0:levels[s.slot]??1}));
 async function play(){if(playing){stop();return}stopOther();const from=position>=info.frames?0:position,settings=current();setPlaying(true);await player.start(info.id,'binaural',freshEdit(info.frames),info.rate,from,info.frames,setPosition,()=>setPlaying(false),setStatus,(offset,count)=>invoke<string>('project_stem_audio',{id:info.id,levels:settings,offset,count}));}
 async function exportMix(){stop();setBusy(true);try{const path=await invoke<string>('project_stem_export',{id:info.id,levels:current()});setStatus('Guardado: '+path);report('Remezcla guardada: '+path)}catch(e){setStatus(String(e))}finally{setBusy(false)}}
 if(!stems.length)return status?<p>{status}</p>:null;
 return <section className="stem-panel"><h2>Mezclador de pistas independientes</h2><div className="stem-grid">{stems.map(s=><div className="stem-card" key={s.slot}><strong>{s.name}</strong><small>Desde {(s.startFrame/info.rate).toFixed(2)} s</small><label>Ganancia {Math.round((levels[s.slot]??1)*100)}%<input type="range" min="0" max="2" step=".01" value={levels[s.slot]??1} disabled={playing||busy} onChange={e=>setLevels(v=>({...v,[s.slot]:+e.target.value}))}/></label><div className="quick"><button disabled={playing||busy} className={muted.includes(s.slot)?'chosen':''} onClick={()=>setMuted(a=>a.includes(s.slot)?a.filter(x=>x!==s.slot):[...a,s.slot])}>Mute</button><button disabled={playing||busy} className={solo===s.slot?'chosen':''} onClick={()=>setSolo(solo===s.slot?null:s.slot)}>Solo</button></div></div>)}</div><div className="project-toolbar"><button disabled={busy} onClick={()=>void play()}>{playing?'■ Detener mezcla':'▶ Escuchar remezcla'}</button><button disabled={busy||playing} onClick={()=>void exportMix()}>Exportar remezcla PCM24</button><label>Posición {(position/info.rate).toFixed(1)} s<input type="range" min="0" max={Math.max(1,info.frames)} value={position} onChange={e=>{stop();setPosition(+e.target.value)}}/></label></div><p>{status||'Pistas estéreo capturadas después de su espacialización y ganancia, antes del compresor global. Ajustes de ganancia aplicados al iniciar la escucha; esta remezcla no aplica los recortes del editor ni el compresor original. Evita elevar todas las pistas para no saturar.'}</p></section>
}
