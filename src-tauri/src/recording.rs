use std::{fs::{self,File,OpenOptions},io::{Read,Write,Seek,SeekFrom},path::{Path,PathBuf},sync::Mutex,time::{SystemTime,UNIX_EPOCH}};
use base64::{Engine as _,engine::general_purpose::STANDARD};
use tauri::{Manager,State};
use serde::Serialize;
const SEG_SECONDS:u64=1800;
const MAX_CHUNK:usize=9*192000;
fn err(e:impl std::fmt::Display)->String{e.to_string()}
type R<T>=Result<T,String>;
#[derive(Default)]
pub struct Recorder(pub Mutex<Option<Session>>);
impl Recorder{pub fn busy(&self)->bool{self.0.lock().map(|s|s.is_some()).unwrap_or(true)}}
pub struct Session{ id:String,dir:PathBuf,rate:u32,frames:u64,seq:u64 }
#[derive(Serialize)]
pub struct RecordingInfo{id:String,path:String,rate:u32,frames:u64,seconds:f64,segments:u64}
fn header(rate:u32,channels:u16,bytes:u32)->[u8;44]{
 let mut h=[0u8;44];h[0..4].copy_from_slice(b"RIFF");h[4..8].copy_from_slice(&(36+bytes+(bytes%2)).to_le_bytes());h[8..16].copy_from_slice(b"WAVEfmt ");h[16..20].copy_from_slice(&16u32.to_le_bytes());h[20..22].copy_from_slice(&1u16.to_le_bytes());h[22..24].copy_from_slice(&channels.to_le_bytes());h[24..28].copy_from_slice(&rate.to_le_bytes());let align=channels*3;h[28..32].copy_from_slice(&(rate*align as u32).to_le_bytes());h[32..34].copy_from_slice(&align.to_le_bytes());h[34..36].copy_from_slice(&24u16.to_le_bytes());h[36..40].copy_from_slice(b"data");h[40..44].copy_from_slice(&bytes.to_le_bytes());h
}
fn append_wav(path:&Path,rate:u32,channels:u16,data:&[u8])->R<()>{
 let mut f=OpenOptions::new().create(true).read(true).write(true).open(path).map_err(err)?;
 let len=f.metadata().map_err(err)?.len();if len==0{f.write_all(&header(rate,channels,0)).map_err(err)?}else if len<44{return Err("WAV truncado".into())}
 let old=if len==0{0}else{let mut size=[0u8;4];f.seek(SeekFrom::Start(40)).map_err(err)?;f.read_exact(&mut size).map_err(err)?;let n=u32::from_le_bytes(size) as u64;if len!=44+n+n%2{return Err("WAV incompleto".into())}n};let total=old+data.len() as u64;if total>u32::MAX as u64-37{return Err("Límite WAV".into())}
 f.seek(SeekFrom::Start(44+old)).map_err(err)?;f.write_all(data).map_err(err)?;if total%2!=0{f.write_all(&[0]).map_err(err)?}f.set_len(44+total+total%2).map_err(err)?;f.seek(SeekFrom::Start(0)).map_err(err)?;f.write_all(&header(rate,channels,total as u32)).map_err(err)?;f.sync_data().map_err(err)
}
fn base(app:&tauri::AppHandle)->R<PathBuf>{let p=app.path().app_data_dir().map_err(err)?.join("recordings");fs::create_dir_all(&p).map_err(err)?;Ok(p)}
fn safe_id(id:&str)->bool{!id.is_empty()&&id.len()<=64&&id.bytes().all(|b|b.is_ascii_digit()||b==b'-')}
fn info(s:&Session)->RecordingInfo{RecordingInfo{id:s.id.clone(),path:s.dir.to_string_lossy().into_owned(),rate:s.rate,frames:s.frames,seconds:s.frames as f64/s.rate as f64,segments:(s.frames+s.rate as u64*SEG_SECONDS-1)/(s.rate as u64*SEG_SECONDS)}}
#[tauri::command]
pub fn recording_start(app:tauri::AppHandle,state:State<Recorder>,rate:u32)->R<RecordingInfo>{
 if !(16000..=192000).contains(&rate){return Err("Frecuencia no válida".into())}let mut lock=state.0.lock().map_err(err)?;if lock.is_some(){return Err("Ya hay una sesión activa".into())}
 let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_millis();let root=base(&app)?;let mut n=0;let (id,dir)=loop{let id=format!("{}-{}",stamp,n);let dir=root.join(&id);match fs::create_dir(&dir){Ok(())=>break(id,dir),Err(e) if e.kind()==std::io::ErrorKind::AlreadyExists=>n+=1,Err(e)=>return Err(err(e))}};
 fs::write(dir.join("session.json"),format!("{{\"rate\":{},\"segmentSeconds\":{},\"format\":\"PCM24\",\"state\":\"recording\"}}",rate,SEG_SECONDS)).map_err(err)?;
 let s=Session{id,dir,rate,frames:0,seq:0};let out=info(&s);*lock=Some(s);Ok(out)
}
#[derive(serde::Deserialize)]
pub struct StemBlock{slot:u32,name:String,pcm:String}
fn stem_write(dir:&Path,rate:u32,slot:u32,seg:u64,offset:u64,data:&[u8])->R<()>{let path=dir.join(format!("stem-{:02}-{:04}.wav",slot,seg+1));if !path.exists()&&offset>0{let bytes=offset*6;if bytes>u32::MAX as u64-37{return Err("Stem demasiado grande".into())}let mut f=OpenOptions::new().write(true).create_new(true).open(&path).map_err(err)?;f.write_all(&header(rate,2,bytes as u32)).map_err(err)?;f.set_len(44+bytes).map_err(err)?;f.sync_data().map_err(err)?;}append_wav(&path,rate,2,data)}
#[tauri::command]
pub async fn recording_append(state:State<'_, Recorder>,id:String,seq:u64,pcm:String,events:Vec<serde_json::Value>,stems:Option<Vec<StemBlock>>)->R<u64>{
 if pcm.len()>MAX_CHUNK*4/3+8||events.len()>10000{return Err("Bloque demasiado grande".into())}
 let bytes=STANDARD.decode(pcm).map_err(err)?;if bytes.len()%9!=0||bytes.len()>MAX_CHUNK{return Err("Bloque PCM inválido".into())}
 let mut lock=state.0.lock().map_err(err)?;let s=lock.as_mut().ok_or("No hay sesión")?;if s.id!=id||s.seq!=seq{return Err("Sesión o secuencia incorrecta".into())}
 let mut decoded=Vec::new();let mut slots=std::collections::HashSet::new();for stem in stems.unwrap_or_default(){if stem.slot>=8||!slots.insert(stem.slot)||stem.name.len()>480||stem.pcm.len()>MAX_CHUNK*4/3+8{return Err("Stem inválido".into())}let pcm=STANDARD.decode(stem.pcm).map_err(err)?;if pcm.len()!=bytes.len()/9*6{return Err("Longitud de stem inválida".into())}let meta=s.dir.join(format!("stem-{:02}.json",stem.slot));if !meta.exists(){fs::write(&meta,serde_json::to_vec(&serde_json::json!({"slot":stem.slot,"name":stem.name,"startFrame":s.frames})).map_err(err)?).map_err(err)?;}decoded.push((stem.slot,pcm));}
 let limit=s.rate as u64*SEG_SECONDS;let mut at=0;
 while at<bytes.len()/9{let seg=s.frames/limit;let count=((limit-s.frames%limit) as usize).min(bytes.len()/9-at);let mut dry=Vec::with_capacity(count*3);let mut wet=Vec::with_capacity(count*6);
 for v in bytes[at*9..(at+count)*9].chunks_exact(9){dry.extend_from_slice(&v[..3]);wet.extend_from_slice(&v[3..])}
 append_wav(&s.dir.join(format!("voz-{:04}.wav",seg+1)),s.rate,1,&dry)?;
 append_wav(&s.dir.join(format!("binaural-{:04}.wav",seg+1)),s.rate,2,&wet)?;
 for (slot,pcm) in &decoded{stem_write(&s.dir,s.rate,*slot,seg,s.frames%limit,&pcm[at*6..(at+count)*6])?;}
 s.frames+=count as u64;at+=count;
 }
 if !events.is_empty(){let mut j=OpenOptions::new().create(true).append(true).open(s.dir.join("automation.jsonl")).map_err(err)?;for e in events{serde_json::to_writer(&mut j,&e).map_err(err)?;j.write_all(b"\n").map_err(err)?}j.sync_data().map_err(err)?}
 s.seq+=1;Ok(s.frames)
}
#[tauri::command]
pub async fn recording_finish(state:State<'_, Recorder>,id:String)->R<RecordingInfo>{
 let mut l=state.0.lock().map_err(err)?;let s=l.as_ref().ok_or("No hay sesión")?;if s.id!=id{return Err("Sesión incorrecta".into())}
 let result=info(s);fs::write(s.dir.join("session.json"),format!("{{\"rate\":{},\"frames\":{},\"segmentSeconds\":{},\"format\":\"PCM24\",\"state\":\"finished\"}}",s.rate,s.frames,SEG_SECONDS)).map_err(err)?;*l=None;Ok(result)
}
#[tauri::command]
pub fn recording_abort(state:State<Recorder>,id:String)->R<()>{
 let mut l=state.0.lock().map_err(err)?;if l.as_ref().map(|s|s.id.as_str())==Some(id.as_str()){*l=None}Ok(())
}
#[tauri::command]
pub fn recording_folder(app:tauri::AppHandle,id:String)->R<()>{
 if !safe_id(&id){return Err("Identificador inválido".into())}let dir=base(&app)?.join(id);if !dir.is_dir(){return Err("Sesión no encontrada".into())}
 #[cfg(target_os="windows")]{std::process::Command::new("explorer.exe").arg(dir).spawn().map_err(err)?;}
 #[cfg(not(target_os="windows"))]{let _=dir;return Err("Solo Windows".into());}
 #[allow(unreachable_code)] Ok(())
}
#[tauri::command]
pub async fn recording_trim(app:tauri::AppHandle,id:String,start:f64,end:f64,track:String)->R<String>{
 if !safe_id(&id)||!start.is_finite()||!end.is_finite()||start<0.||end<=start||!["voz","binaural"].contains(&track.as_str()){return Err("Rango inválido".into())}
 let dir=base(&app)?.join(id);let meta:serde_json::Value=serde_json::from_slice(&fs::read(dir.join("session.json")).map_err(err)?).map_err(err)?;
 if meta["state"]!="finished"{return Err("Termina la sesión primero".into())}
 let rate=meta["rate"].as_u64().ok_or("Frecuencia ausente")?;if !(16000..=192000).contains(&rate){return Err("Frecuencia inválida".into())}let total=meta["frames"].as_u64().ok_or("Duración ausente")?;
 let a=(start*rate as f64).round() as u64;let b=((end*rate as f64).round() as u64).min(total);if b<=a{return Err("Selección vacía".into())}
 let ch=if track=="voz"{1u16}else{2u16};let align=ch as u64*3;let size=(b-a).checked_mul(align).ok_or("Rango demasiado grande")?;if size>u32::MAX as u64-37{return Err("Selección supera el límite WAV; elige un tramo menor".into())}
 let name=format!("recorte-{}-{}-{}.wav",track,a,b);let path=dir.join(&name);let temp=dir.join(format!("{}.partial",name));let mut out=File::create(&temp).map_err(err)?;out.write_all(&header(rate as u32,ch,size as u32)).map_err(err)?;
 let limit=rate*SEG_SECONDS;let mut frame=a;while frame<b{let seg=frame/limit;let count=(limit-frame%limit).min(b-frame);let mut src=File::open(dir.join(format!("{}-{:04}.wav",track,seg+1))).map_err(err)?;src.seek(SeekFrom::Start(44+(frame%limit)*align)).map_err(err)?;let copied=std::io::copy(&mut src.take(count*align),&mut out).map_err(err)?;if copied!=count*align{return Err("Archivo incompleto".into())}frame+=count}
 if size%2!=0{out.write_all(&[0]).map_err(err)?}out.sync_all().map_err(err)?;drop(out);if path.exists(){fs::remove_file(&path).map_err(err)?}fs::rename(temp,&path).map_err(err)?;Ok(path.to_string_lossy().into_owned())
}
#[cfg(test)] mod tests{use super::*;#[test]fn wav_header(){let h=header(48000,2,600);assert_eq!(&h[..4],b"RIFF");assert_eq!(&h[36..40],b"data");assert_eq!(u32::from_le_bytes(h[4..8].try_into().unwrap()),636);assert_eq!(u32::from_le_bytes(h[28..32].try_into().unwrap()),288000);assert_eq!(u16::from_le_bytes(h[34..36].try_into().unwrap()),24)}#[test]fn safe_paths(){assert!(safe_id("123-0"));assert!(!safe_id("../x"));assert!(!safe_id(""))}}

#[cfg(test)] #[test] fn odd_pcm_padding(){let dir=std::env::temp_dir().join(format!("asmr-pad-{}",std::process::id()));let _=fs::remove_file(&dir);append_wav(&dir,48000,1,&[1,2,3]).unwrap();let x=fs::read(&dir).unwrap();assert_eq!(x.len(),48);assert_eq!(&x[44..],[1,2,3,0]);append_wav(&dir,48000,1,&[4,5,6]).unwrap();let x=fs::read(&dir).unwrap();assert_eq!(x.len(),50);assert_eq!(&x[44..],[1,2,3,4,5,6]);let _=fs::remove_file(dir);}

fn read24(b:&[u8])->f64 { let n=((b[0] as i32)|((b[1] as i32)<<8)|((b[2] as i32)<<16))<<8>>8; n as f64/8388608.0 }
fn write24(v:f64,b:&mut [u8]){let n=(v.clamp(-1.,1.-1./8388608.)*8388608.).round() as i32;let x=n.to_le_bytes();b.copy_from_slice(&x[..3]);}
fn master_gain(peak:f64,rms:f64,target_db:f64)->f64 {
 if peak<=1e-9 || rms<=1e-9 {return 1.;}
 let desired=10f64.powf(target_db/20.)/rms;
 desired.min(10f64.powf(3./20.)).min(10f64.powf(-2./20.)/peak)
}
fn verified_stereo(path:&Path,rate:u32,frames:u64)->R<File>{
 let mut src=File::open(path).map_err(err)?;let mut h=[0u8;44];src.read_exact(&mut h).map_err(err)?;
 let bytes=frames.checked_mul(6).ok_or("Tamaño inválido")?;
 if bytes>u32::MAX as u64-37||h!=header(rate,2,bytes as u32)||src.metadata().map_err(err)?.len()!=44+bytes{return Err("Segmento WAV inválido".into())}Ok(src)
}
#[derive(Serialize)]
pub struct MasterInfo{path:String,gain_db:f64,peak_db:f64,rms_db:f64,segments:u64}
#[tauri::command]
pub async fn recording_master(app:tauri::AppHandle,id:String,profile:String)->R<MasterInfo>{
 if !safe_id(&id)||!["natural","soft","close"].contains(&profile.as_str()){return Err("Perfil inválido".into())}
 let dir=base(&app)?.join(id);let meta:serde_json::Value=serde_json::from_slice(&fs::read(dir.join("session.json")).map_err(err)?).map_err(err)?;
 if meta["state"]!="finished"{return Err("Termina la sesión primero".into())}
 let rate=meta["rate"].as_u64().ok_or("Frecuencia ausente")?;if !(16000..=192000).contains(&rate){return Err("Frecuencia inválida".into())}
 let frames=meta["frames"].as_u64().ok_or("Duración ausente")?;if frames==0{return Err("Sesión vacía".into())}
 let limit=rate*SEG_SECONDS;let segments=(frames-1)/limit+1;
 let mut buf=vec![0u8;6*16384];let mut peak=0f64;let mut energy=0f64;let mut count=0u64;
 for seg in 0..segments{let n=(frames-seg*limit).min(limit);let mut src=verified_stereo(&dir.join(format!("binaural-{:04}.wav",seg+1)),rate as u32,n)?;let mut left=n*6;
 while left>0{let len=left.min(buf.len() as u64) as usize;src.read_exact(&mut buf[..len]).map_err(err)?;for b in buf[..len].chunks_exact(3){let x=read24(b);peak=peak.max(x.abs());energy+=x*x;count+=1}left-=len as u64;}}
 let rms=(energy/count as f64).sqrt();let target=match profile.as_str(){"soft"=>-26.,"close"=>-22.,_=>-24.};let gain=master_gain(peak,rms,target);
 let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_millis();let out=dir.join(format!("master-{}-{}",profile,stamp));fs::create_dir(&out).map_err(err)?;
 let result=(||->R<MasterInfo>{
 for seg in 0..segments{let n=(frames-seg*limit).min(limit);let mut src=verified_stereo(&dir.join(format!("binaural-{:04}.wav",seg+1)),rate as u32,n)?;let mut dst=OpenOptions::new().write(true).create_new(true).open(out.join(format!("master-{:04}.wav",seg+1))).map_err(err)?;dst.write_all(&header(rate as u32,2,(n*6) as u32)).map_err(err)?;let mut left=n*6;
 while left>0{let len=left.min(buf.len() as u64) as usize;src.read_exact(&mut buf[..len]).map_err(err)?;for b in buf[..len].chunks_exact_mut(3){let x=read24(b)*gain;write24(x,b)}dst.write_all(&buf[..len]).map_err(err)?;left-=len as u64;}dst.sync_all().map_err(err)?;}
 let db=|x:f64|20.*x.max(1e-12).log10();let result=MasterInfo{path:out.to_string_lossy().into_owned(),gain_db:db(gain),peak_db:db(peak*gain),rms_db:db(rms*gain),segments};
 fs::write(out.join("master.json"),serde_json::to_vec_pretty(&result).map_err(err)?).map_err(err)?;Ok(result)
 })();if result.is_err(){let _=fs::remove_dir_all(&out);}result
}
#[cfg(test)] #[test] fn mastering_keeps_stereo_ratio_and_peak(){let gain=master_gain(0.95,0.1,-22.);assert!(0.95*gain<=10f64.powf(-2./20.)+1e-12);let mut l=[0;3];let mut r=[0;3];write24(0.4*gain,&mut l);write24(-0.2*gain,&mut r);assert!((read24(&l)+2.*read24(&r)).abs()<4./8388608.);assert_eq!(master_gain(0.,0.,-24.),1.);assert!(master_gain(0.01,0.001,-22.)<=10f64.powf(3./20.));}

#[derive(Default)]pub struct OfflineRecorder(Mutex<Option<OfflineSession>>);
impl OfflineRecorder{pub fn busy(&self)->bool{self.0.lock().map(|s|s.is_some()).unwrap_or(true)}}
struct OfflineSession{token:String,dir:PathBuf,final_dir:PathBuf,frames:u64,written:u64,channels:u16,metadata:serde_json::Value}
fn finished_voice(app:&tauri::AppHandle,id:&str)->R<(PathBuf,u64)>{
 if !safe_id(id){return Err("Identificador inválido".into())}let dir=base(app)?.join(id);
 let m:serde_json::Value=serde_json::from_slice(&fs::read(dir.join("session.json")).map_err(err)?).map_err(err)?;
 if m["state"]!="finished"||m["rate"].as_u64()!=Some(48000){return Err("Se requiere sesión finalizada a 48 kHz".into())}
 Ok((dir,m["frames"].as_u64().ok_or("Duración ausente")?))
}
#[tauri::command]
pub async fn recording_voice_read(app:tauri::AppHandle,id:String,offset:u64,count:u64)->R<String>{
 let (dir,total)=finished_voice(&app,&id)?;if count==0||count>96000||offset>total||count>total-offset{return Err("Rango inválido".into())}
 let limit=48000*SEG_SECONDS;let mut out=vec![0u8;count as usize*3];let mut at=offset;
 while at<offset+count{let seg=at/limit;let n=(total-seg*limit).min(limit);let bytes=n*3;let mut file=File::open(dir.join(format!("voz-{:04}.wav",seg+1))).map_err(err)?;let mut h=[0u8;44];file.read_exact(&mut h).map_err(err)?;
 if h!=header(48000,1,bytes as u32)||file.metadata().map_err(err)?.len()!=44+bytes+bytes%2{return Err("WAV de origen inválido".into())}
 let take=(offset+count-at).min(limit-at%limit);file.seek(SeekFrom::Start(44+at%limit*3)).map_err(err)?;let i=((at-offset)*3) as usize;file.read_exact(&mut out[i..i+(take*3) as usize]).map_err(err)?;at+=take;}
 Ok(STANDARD.encode(out))
}
#[tauri::command]
pub fn offline_start(app:tauri::AppHandle,state:State<'_,OfflineRecorder>,id:String,frames:u64,start:u64,limit:u32,amount:f64,protect:f64,channels:u16,room:f64,backend:String)->R<String>{
 let (dir,total)=finished_voice(&app,&id)?;if !["CPU","WebGPU FIR"].contains(&backend.as_str())||!room.is_finite()||!(0.0..=1.0).contains(&room)||![1,2].contains(&channels)||frames==0||start>total||frames>total-start||![6,12].contains(&limit)||!amount.is_finite()||!(0.0..=1.0).contains(&amount)||!protect.is_finite()||!(0.0..=1.0).contains(&protect){return Err("Parámetros inválidos".into())}
 let mut lock=state.0.lock().map_err(err)?;if lock.is_some(){return Err("Ya hay una restauración activa".into())}
 let token=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos().to_string();let final_dir=dir.join(format!("voz-ia-{}",token));let temp=dir.join(format!("voz-ia-{}.partial",token));fs::create_dir(&temp).map_err(err)?;
 *lock=Some(OfflineSession{token:token.clone(),dir:temp,final_dir,frames,written:0,channels,metadata:serde_json::json!({"model":"DeepFilterNet3 official","limitDb":limit,"amount":amount,"protection":protect,"sourceStart":start,"frames":frames,"rate":48000,"format":"PCM24","channels":channels,"spatial":channels==2,"roomPrediction":room,"spatialBackend":backend})});Ok(token)
}
#[tauri::command]
pub async fn offline_append(state:State<'_,OfflineRecorder>,token:String,offset:u64,pcm:String)->R<()>{
 if pcm.len()>400000{return Err("Bloque demasiado grande".into())}let data=STANDARD.decode(pcm).map_err(err)?;if data.is_empty()||data.len()>96000*3{return Err("PCM inválido".into())}
 let mut lock=state.0.lock().map_err(err)?;let s=lock.as_mut().ok_or("No hay restauración")?;let stride=s.channels as usize*3;if data.len()%stride!=0{return Err("PCM inválido".into())}let frames=(data.len()/stride) as u64;if s.token!=token||offset!=s.written||frames>s.frames-s.written{return Err("Secuencia incorrecta".into())}
 let limit=48000*SEG_SECONDS;let mut pos=0;while pos<frames{let seg=s.written/limit;let n=(frames-pos).min(limit-s.written%limit);append_wav(&s.dir.join(format!("voz-restaurada-{:04}.wav",seg+1)),48000,s.channels,&data[pos as usize*stride..(pos+n) as usize*stride])?;pos+=n;s.written+=n;}Ok(())
}
#[tauri::command]
pub async fn offline_finish(state:State<'_,OfflineRecorder>,token:String,backend:String)->R<String>{
 let mut lock=state.0.lock().map_err(err)?;let s=lock.as_mut().ok_or("No hay restauración")?;if !["CPU","WebGPU FIR","CPU (fallback)"].contains(&backend.as_str()){return Err("Backend inválido".into())}if s.token!=token||s.written!=s.frames{return Err("Restauración incompleta".into())}
 s.metadata["finalSpatialBackend"]=serde_json::json!(backend);fs::write(s.dir.join("restoration.json"),serde_json::to_vec_pretty(&s.metadata).map_err(err)?).map_err(err)?;fs::rename(&s.dir,&s.final_dir).map_err(err)?;let path=s.final_dir.to_string_lossy().into_owned();*lock=None;Ok(path)
}
#[tauri::command]
pub fn offline_abort(state:State<'_,OfflineRecorder>,token:String)->R<()>{
 let mut lock=state.0.lock().map_err(err)?;if lock.as_ref().map(|s|s.token.as_str())==Some(token.as_str()){let s=lock.take().unwrap();fs::remove_dir_all(s.dir).map_err(err)?}Ok(())
}

#[path="projects.rs"]
pub mod projects;
