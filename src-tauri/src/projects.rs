// Session browsing, recovery and non-destructive editing. Originals are read-only here.
use super::*;
use std::io::{BufRead,BufReader};
use serde::Deserialize;
const MAX_PROJECT:usize=2*1024*1024;
const MAX_EVENTS:u64=32*1024*1024;
#[derive(Serialize)]
pub struct Entry{id:String,rate:u32,frames:u64,seconds:f64,state:String}
#[derive(Clone,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Clip{pub id:String,pub start:u64,pub end:u64,pub gain:f64,pub fade_in:u64,pub fade_out:u64}
#[derive(Clone,Serialize,Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edit{pub version:u32,pub name:String,pub voice:Vec<Clip>,pub binaural:Vec<Clip>}
fn meta(dir:&Path)->R<(u32,u64,String)>{let m:serde_json::Value=serde_json::from_slice(&fs::read(dir.join("session.json")).map_err(err)?).map_err(err)?;let rate=m["rate"].as_u64().filter(|x|(16000..=192000).contains(x)).ok_or("Frecuencia inválida")? as u32;let state=m["state"].as_str().ok_or("Estado inválido")?.to_string();Ok((rate,m["frames"].as_u64().unwrap_or(0),state))}
fn track_info(track:&str)->R<u16>{match track{"voz"=>Ok(1),"binaural"=>Ok(2),_=>Err("Pista inválida".into())}}
fn session(app:&tauri::AppHandle,id:&str)->R<(PathBuf,u32,u64)>{if !safe_id(id){return Err("ID inválido".into())}let dir=base(app)?.join(id);let (rate,frames,state)=meta(&dir)?;if state!="finished"{return Err("Sesión no finalizada".into())}Ok((dir,rate,frames))}
fn wav_prefix(path:&Path,rate:u32,ch:u16)->R<(File,u64)>{let mut f=File::open(path).map_err(err)?;let mut h=[0u8;44];f.read_exact(&mut h).map_err(err)?;let bytes=u32::from_le_bytes(h[40..44].try_into().unwrap());if bytes>u32::MAX-37||bytes%(ch as u32*3)!=0||h!=header(rate,ch,bytes){return Err("Cabecera PCM inválida".into())}let len=f.metadata().map_err(err)?.len().saturating_sub(44);let frames=(len.min(bytes as u64))/(ch as u64*3);Ok((f,frames))}
fn common_prefix(dir:&Path,rate:u32)->u64{let limit=rate as u64*SEG_SECONDS;let mut total=0;for seg in 1..=10000{let a=wav_prefix(&dir.join(format!("voz-{:04}.wav",seg)),rate,1);let b=wav_prefix(&dir.join(format!("binaural-{:04}.wav",seg)),rate,2);match(a,b){(Ok((_,a)),Ok((_,b)))=>{let n=a.min(b).min(limit);total+=n;if n<limit{break}},_=>break}}total}
#[tauri::command]
pub async fn project_list(app:tauri::AppHandle,state:State<'_,Recorder>)->R<Vec<Entry>>{
 let active=state.0.lock().map_err(err)?.as_ref().map(|s|s.id.clone());let mut result=Vec::new();
 for item in fs::read_dir(base(&app)?).map_err(err)?{let Ok(item)=item else{continue};let id=item.file_name().to_string_lossy().into_owned();if !safe_id(&id)||!item.file_type().map(|t|t.is_dir()).unwrap_or(false){continue}let Ok((rate,mut frames,mut st))=meta(&item.path())else{continue};if st=="recording"{if active.as_deref()==Some(id.as_str()){continue}frames=common_prefix(&item.path(),rate);st="interrupted".into()}else if st!="finished"{continue}result.push(Entry{id,rate,frames,seconds:frames as f64/rate as f64,state:st});}
 result.sort_by(|a,b|b.id.cmp(&a.id));Ok(result)
}
#[tauri::command]
pub async fn project_recover(app:tauri::AppHandle,state:State<'_,Recorder>,id:String)->R<RecordingInfo>{
 if !safe_id(&id){return Err("ID inválido".into())}if state.0.lock().map_err(err)?.is_some(){return Err("Detén la grabación primero".into())}let root=base(&app)?;let dir=root.join(&id);let(rate,_,st)=meta(&dir)?;if st!="recording"{return Err("No es una sesión interrumpida".into())}let frames=common_prefix(&dir,rate);if frames==0{return Err("No hay bloques completos recuperables".into())}
 let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();let new_id=format!("{}-0",stamp);let dest=root.join(&new_id);fs::create_dir(&dest).map_err(err)?;
 let res=(||->R<RecordingInfo>{let limit=rate as u64*SEG_SECONDS;let mut at=0;while at<frames{let n=(frames-at).min(limit);let seg=at/limit+1;for (track,ch) in [("voz",1u16),("binaural",2u16)]{let name=format!("{}-{:04}.wav",track,seg);let(mut src,available)=wav_prefix(&dir.join(&name),rate,ch)?;if available<n{return Err("Origen cambió".into())}let bytes=n*ch as u64*3;let mut out=File::create(dest.join(name)).map_err(err)?;out.write_all(&header(rate,ch,bytes as u32)).map_err(err)?;if std::io::copy(&mut Read::by_ref(&mut src).take(bytes),&mut out).map_err(err)?!=bytes{return Err("Bloque incompleto".into())}if bytes%2!=0{out.write_all(&[0]).map_err(err)?}out.sync_all().map_err(err)?;}at+=n;}
 let events=dir.join("automation.jsonl");if events.is_file(){let mut out=File::create(dest.join("automation.jsonl")).map_err(err)?;for line in BufReader::new(File::open(events).map_err(err)?.take(MAX_EVENTS)).lines(){let Ok(line)=line else{break};let Ok(v)=serde_json::from_str::<serde_json::Value>(&line)else{continue};if v["time"].as_f64().map(|t|t>=0.&&t<=frames as f64/rate as f64).unwrap_or(false){serde_json::to_writer(&mut out,&v).map_err(err)?;out.write_all(b"\n").map_err(err)?}}out.sync_all().map_err(err)?;}
 fs::write(dest.join("session.json"),serde_json::to_vec_pretty(&serde_json::json!({"rate":rate,"frames":frames,"segmentSeconds":SEG_SECONDS,"format":"PCM24","state":"finished","recoveredFrom":id})).map_err(err)?).map_err(err)?;
 Ok(info(&Session{id:new_id,dir:dest.clone(),rate,frames,seq:0}))})();if res.is_err(){let _=fs::remove_dir_all(&dest);}res
}
#[tauri::command]
pub async fn project_open(app:tauri::AppHandle,id:String)->R<serde_json::Value>{let(dir,rate,frames)=session(&app,&id)?;let events=dir.join("automation.jsonl");let mut list=Vec::new();let mut truncated=false;if events.is_file(){let file=File::open(events).map_err(err)?;truncated=file.metadata().map_err(err)?.len()>MAX_EVENTS;for line in BufReader::new(file.take(MAX_EVENTS)).lines(){let Ok(line)=line else{break};if let Ok(v)=serde_json::from_str::<serde_json::Value>(&line){list.push(v);}}}
 let latest=latest_edit(&dir,frames)?;let rec=info(&Session{id,dir,rate,frames,seq:0});Ok(serde_json::json!({"recording":rec,"events":list,"eventsTruncated":truncated,"edit":latest}))}
fn validate(edit:&Edit,total:u64)->R<()>{if edit.version!=1||edit.name.len()>240{return Err("Proyecto inválido".into())}for lane in [&edit.voice,&edit.binaural]{if lane.len()>2048{return Err("Demasiados clips".into())}let mut sum=0u64;let mut ids=std::collections::HashSet::new();for c in lane{if c.id.is_empty()||c.id.len()>80||!ids.insert(&c.id)||c.end<=c.start||c.end>total||!c.gain.is_finite()||!(0.0..=2.0).contains(&c.gain)||c.fade_in>c.end-c.start||c.fade_out>c.end-c.start{return Err("Clip inválido".into())}sum=sum.checked_add(c.end-c.start).ok_or("Duración inválida")?;}if sum>total.saturating_mul(8){return Err("Edición demasiado larga".into())}}Ok(())}
fn latest_edit(dir:&Path,total:u64)->R<Option<Edit>>{let path=dir.join("edits");if !path.is_dir(){return Ok(None)}let mut files=fs::read_dir(path).map_err(err)?.filter_map(Result::ok).map(|e|e.path()).filter(|p|p.extension().and_then(|s|s.to_str())==Some("json")).collect::<Vec<_>>();files.sort();for p in files.iter().rev(){if fs::metadata(p).map_err(err)?.len()>MAX_PROJECT as u64{continue}if let Ok(edit)=serde_json::from_slice::<Edit>(&fs::read(p).map_err(err)?){if validate(&edit,total).is_ok(){return Ok(Some(edit))}}}Ok(None)}
#[tauri::command]
pub async fn project_save(app:tauri::AppHandle,id:String,edit:Edit)->R<String>{let(dir,_,frames)=session(&app,&id)?;validate(&edit,frames)?;let bytes=serde_json::to_vec(&edit).map_err(err)?;if bytes.len()>MAX_PROJECT{return Err("Proyecto demasiado grande".into())}let out=dir.join("edits");fs::create_dir_all(&out).map_err(err)?;let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();let name=format!("{:030}",stamp);let temp=out.join(format!("{}.partial",name));let final_path=out.join(format!("{}.json",name));let mut f=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(err)?;f.write_all(&bytes).map_err(err)?;f.sync_all().map_err(err)?;drop(f);fs::rename(temp,&final_path).map_err(err)?;Ok(name)}
fn read_frames(dir:&Path,rate:u32,total:u64,track:&str,offset:u64,count:u64)->R<Vec<u8>>{let ch=track_info(track)?;if offset>total||count>total-offset||count>rate as u64*2{return Err("Rango PCM inválido".into())}let stride=ch as u64*3;let mut buf=vec![0u8;(count*stride) as usize];let limit=rate as u64*SEG_SECONDS;let mut at=offset;while at<offset+count{let seg=at/limit;let(mut src,n)=wav_prefix(&dir.join(format!("{}-{:04}.wav",track,seg+1)),rate,ch)?;let take=(offset+count-at).min(limit-at%limit);if at%limit+take>n{return Err("WAV incompleto".into())}src.seek(SeekFrom::Start(44+at%limit*stride)).map_err(err)?;let a=((at-offset)*stride)as usize;src.read_exact(&mut buf[a..a+(take*stride)as usize]).map_err(err)?;at+=take;}Ok(buf)}
fn duration(clips:&[Clip])->u64{clips.iter().map(|c|c.end-c.start).sum()}
fn clip_gain(c:&Clip,pos:u64)->f64{let n=c.end-c.start;let a=if c.fade_in>0{(pos as f64/c.fade_in as f64).min(1.)}else{1.};let b=if c.fade_out>0{((n-1-pos)as f64/c.fade_out as f64).min(1.)}else{1.};c.gain*a.min(b)}
fn render(dir:&Path,rate:u32,total:u64,track:&str,clips:&[Clip],offset:u64,count:u64)->R<Vec<u8>>{let ch=track_info(track)? as usize;let len=duration(clips);if offset>len||count>len-offset||count>rate as u64*2{return Err("Rango de edición inválido".into())}let mut result=Vec::with_capacity(count as usize*ch*3);let mut timeline=0;let end=offset+count;for c in clips{let n=c.end-c.start;let a=offset.max(timeline);let b=end.min(timeline+n);if b>a{let pos=a-timeline;let mut pcm=read_frames(dir,rate,total,track,c.start+pos,b-a)?;for(i,frame)in pcm.chunks_exact_mut(ch*3).enumerate(){let gain=clip_gain(c,pos+i as u64);for s in frame.chunks_exact_mut(3){let v=read24(s)*gain;write24(v,s)}}result.extend_from_slice(&pcm);}timeline+=n;if timeline>=end{break}}if result.len()!=count as usize*ch*3{return Err("Render incompleto".into())}Ok(result)}
#[tauri::command]
pub async fn project_audio(app:tauri::AppHandle,id:String,track:String,edit:Edit,offset:u64,count:u64)->R<String>{let(dir,rate,total)=session(&app,&id)?;validate(&edit,total)?;let clips=if track=="voz"{&edit.voice}else{&edit.binaural};Ok(STANDARD.encode(render(&dir,rate,total,&track,clips,offset,count)?))}
#[tauri::command]
pub async fn project_peaks(app:tauri::AppHandle,id:String,track:String,start:u64,end:u64,bins:usize)->R<Vec<[f32;2]>>{let(dir,rate,total)=session(&app,&id)?;if start>=end||end>total||bins==0||bins>2048{return Err("Rango inválido".into())}let ch=track_info(&track)? as usize;let mut peaks=vec![[0f32,0f32];bins];let mut at=start;while at<end{let count=(end-at).min(rate as u64*2);let pcm=read_frames(&dir,rate,total,&track,at,count)?;for(i,frame)in pcm.chunks_exact(ch*3).enumerate(){let j=(((at-start+i as u64)as u128*bins as u128)/(end-start)as u128)as usize;for sample in frame.chunks_exact(3){let v=read24(sample) as f32;peaks[j][0]=peaks[j][0].min(v);peaks[j][1]=peaks[j][1].max(v);}}at+=count;}Ok(peaks)}
#[tauri::command]
pub async fn project_export(app:tauri::AppHandle,id:String,track:String,edit:Edit)->R<String>{let(dir,rate,total)=session(&app,&id)?;validate(&edit,total)?;let ch=track_info(&track)?;let clips=if ch==1{&edit.voice}else{&edit.binaural};let frames=duration(clips);if frames==0{return Err("Pista vacía".into())}let bytes=frames.checked_mul(ch as u64*3).ok_or("Tamaño inválido")?;if bytes>u32::MAX as u64-37{return Err("Exportación supera 4 GB; divide la pista".into())}
 let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();let name=format!("edicion-{}-{}.wav",track,stamp);let path=dir.join(&name);let temp=dir.join(format!("{}.partial",name));let res=(||->R<String>{let mut out=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(err)?;out.write_all(&header(rate,ch,bytes as u32)).map_err(err)?;let mut at=0;while at<frames{let n=(frames-at).min(rate as u64*2);out.write_all(&render(&dir,rate,total,&track,clips,at,n)?).map_err(err)?;at+=n;}if bytes%2!=0{out.write_all(&[0]).map_err(err)?}out.sync_all().map_err(err)?;drop(out);fs::rename(&temp,&path).map_err(err)?;Ok(path.to_string_lossy().into_owned())})();if res.is_err(){let _=fs::remove_file(temp);}res}
#[cfg(test)]mod tests{use super::*;#[test]fn fade_and_validation(){let c=Clip{id:"a".into(),start:10,end:20,gain:1.,fade_in:2,fade_out:2};assert_eq!(clip_gain(&c,0),0.);assert_eq!(clip_gain(&c,5),1.);assert_eq!(clip_gain(&c,9),0.);let mut edit=Edit{version:1,name:"test".into(),voice:vec![c.clone()],binaural:vec![]};assert!(validate(&edit,20).is_ok());edit.voice.push(c);assert!(validate(&edit,20).is_err());}}

#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct StemInfo{slot:u32,name:String,start_frame:u64}
#[derive(Clone,Serialize,Deserialize)]
pub struct StemLevel{slot:u32,gain:f64}
fn stems(dir:&Path,total:u64)->R<Vec<StemInfo>>{let mut result=Vec::new();for slot in 0..8{let path=dir.join(format!("stem-{:02}.json",slot));if !path.is_file(){continue}let s:StemInfo=serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;if s.slot!=slot||s.start_frame>=total||s.name.len()>480{continue}result.push(s);}Ok(result)}
#[tauri::command]
pub async fn project_stems(app:tauri::AppHandle,id:String)->R<Vec<StemInfo>>{let(dir,_,total)=session(&app,&id)?;stems(&dir,total)}
fn read_stem(dir:&Path,rate:u32,total:u64,s:&StemInfo,offset:u64,count:u64)->R<Vec<u8>>{
 if offset>total||count>total-offset||count>rate as u64*2{return Err("Rango inválido".into())}
 let mut out=vec![0u8;count as usize*6];let mut at=offset.max(s.start_frame);let end=offset+count;let limit=rate as u64*SEG_SECONDS;
 while at<end{let seg=at/limit;let n=(end-at).min(limit-at%limit);let(mut file,frames)=wav_prefix(&dir.join(format!("stem-{:02}-{:04}.wav",s.slot,seg+1)),rate,2)?;if frames<at%limit+n{return Err("Pista incompleta".into())}file.seek(SeekFrom::Start(44+(at%limit)*6)).map_err(err)?;let i=((at-offset)*6)as usize;file.read_exact(&mut out[i..i+(n*6)as usize]).map_err(err)?;at+=n;}
 Ok(out)
}
fn checked_levels(dir:&Path,total:u64,levels:&[StemLevel])->R<Vec<(StemInfo,f64)>>{let all=stems(dir,total)?;if levels.len()>8||all.is_empty(){return Err("Sin pistas independientes".into())}let mut seen=std::collections::HashSet::new();let mut out=Vec::new();for l in levels{if !seen.insert(l.slot)||!l.gain.is_finite()||!(0.0..=2.0).contains(&l.gain){return Err("Ganancia inválida".into())}let s=all.iter().find(|s|s.slot==l.slot).ok_or("Pista desconocida")?;out.push((s.clone(),l.gain));}Ok(out)}
fn mix_stems(dir:&Path,rate:u32,total:u64,levels:&[(StemInfo,f64)],offset:u64,count:u64)->R<Vec<u8>>{if offset>total||count>total-offset||count>rate as u64*2{return Err("Rango inválido".into())}let mut mix=vec![0f64;count as usize*2];for(s,gain)in levels{if *gain==0.{continue}let data=read_stem(dir,rate,total,s,offset,count)?;for(i,x)in data.chunks_exact(3).enumerate(){mix[i]+=read24(x)*gain;}}let mut out=vec![0u8;count as usize*6];for(i,x)in out.chunks_exact_mut(3).enumerate(){write24(mix[i].clamp(-1.,1.),x)}Ok(out)}
#[tauri::command]
pub async fn project_stem_audio(app:tauri::AppHandle,id:String,levels:Vec<StemLevel>,offset:u64,count:u64)->R<String>{let(dir,rate,total)=session(&app,&id)?;let levels=checked_levels(&dir,total,&levels)?;Ok(STANDARD.encode(mix_stems(&dir,rate,total,&levels,offset,count)?))}
#[tauri::command]
pub async fn project_stem_export(app:tauri::AppHandle,id:String,levels:Vec<StemLevel>)->R<String>{let(dir,rate,total)=session(&app,&id)?;let levels=checked_levels(&dir,total,&levels)?;if total==0||total> (u32::MAX as u64-37)/6{return Err("Exportación vacía o supera el límite WAV".into())}let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();let path=dir.join(format!("remezcla-{}.wav",stamp));let temp=dir.join(format!("remezcla-{}.partial",stamp));let r=(||->R<String>{let mut file=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(err)?;file.write_all(&header(rate,2,(total*6)as u32)).map_err(err)?;let mut at=0;while at<total{let n=(total-at).min(rate as u64*2);file.write_all(&mix_stems(&dir,rate,total,&levels,at,n)?).map_err(err)?;at+=n;}file.sync_all().map_err(err)?;drop(file);fs::rename(&temp,&path).map_err(err)?;Ok(path.to_string_lossy().into_owned())})();if r.is_err(){let _=fs::remove_file(temp);}r}

fn render_stems(dir:&Path,rate:u32,total:u64,levels:&[(StemInfo,f64)],clips:&[Clip],offset:u64,count:u64)->R<Vec<u8>>{
 let len=duration(clips);if offset>len||count>len-offset||count>rate as u64*2{return Err("Rango de remezcla inválido".into())}let mut out=Vec::with_capacity(count as usize*6);let mut timeline=0;let end=offset+count;
 for c in clips{let n=c.end-c.start;let a=offset.max(timeline);let b=end.min(timeline+n);if b>a{let pos=a-timeline;let num=b-a;let mut mix=vec![0f64;num as usize*2];for(s,gain)in levels{if *gain==0.{continue}let data=read_stem(dir,rate,total,s,c.start+pos,num)?;for(i,x)in data.chunks_exact(3).enumerate(){mix[i]+=read24(x)*gain;}}let mut bytes=vec![0u8;num as usize*6];for(i,x)in bytes.chunks_exact_mut(3).enumerate(){write24((mix[i]*clip_gain(c,pos+i as u64/2)).clamp(-1.,1.),x)}out.extend_from_slice(&bytes);}timeline+=n;if timeline>=end{break}}
 if out.len()!=count as usize*6{return Err("Remezcla incompleta".into())}Ok(out)
}
#[tauri::command]
pub async fn project_mix_audio(app:tauri::AppHandle,id:String,levels:Vec<StemLevel>,edit:Edit,offset:u64,count:u64)->R<String>{let(dir,rate,total)=session(&app,&id)?;validate(&edit,total)?;let levels=checked_levels(&dir,total,&levels)?;Ok(STANDARD.encode(render_stems(&dir,rate,total,&levels,&edit.binaural,offset,count)?))}
use flacenc::{bitsink::ByteSink,component::{BitRepr,StreamInfo},config,error::Verify,source::{Context,Fill,FrameBuf}};
use ogg::writing::{PacketWriter,PacketWriteEndInfo};
use opus::{Application,Bitrate,Channels,Encoder};

fn flac_write<F>(out:&mut File,rate:u32,ch:u16,frames:u64,mut read:F)->R<()> where F:FnMut(u64,u64)->R<Vec<u8>>{
 if frames==0||frames>=(1u64<<36){return Err("Duración FLAC inválida".into())}
 const BLOCK:usize=4096;
 let config=config::Encoder::default().into_verified().map_err(|_|"Configuración FLAC inválida")?;
 let mut si=StreamInfo::new(rate as usize,ch as usize,24).map_err(err)?;
 let mut fb=FrameBuf::with_size(ch as usize,BLOCK).map_err(err)?;
 let mut ctx=Context::new(24,ch as usize);
 out.write_all(b"fLaC\x80\x00\x00\x22").map_err(err)?;out.write_all(&[0u8;34]).map_err(err)?;
 let mut at=0;let mut frame=0;while at<frames{let count=(frames-at).min(BLOCK as u64);let pcm=read(at,count)?;if pcm.len()!=count as usize*ch as usize*3{return Err("PCM incompleto".into())}
 fb.fill_le_bytes(&pcm,3).map_err(err)?;ctx.fill_le_bytes(&pcm,3).map_err(err)?;
 let coded=flacenc::encode_fixed_size_frame(&config,&fb,frame,&si).map_err(err)?;si.update_frame_info(&coded);let mut sink=ByteSink::new();coded.write(&mut sink).map_err(|_|"Error codificando trama FLAC")?;out.write_all(sink.as_slice()).map_err(err)?;at+=count;frame+=1;}
 si.set_block_sizes(BLOCK,BLOCK).map_err(err)?;si.set_total_samples(frames as usize);si.set_md5_digest(&ctx.md5_digest());let mut sink=ByteSink::new();si.write(&mut sink).map_err(|_|"Error STREAMINFO")?;if sink.as_slice().len()!=34{return Err("STREAMINFO inválido".into())}out.seek(SeekFrom::Start(8)).map_err(err)?;out.write_all(sink.as_slice()).map_err(err)?;Ok(())
}
fn opus_write<F>(out:&mut File,rate:u32,ch:u16,frames:u64,kbps:u32,mut read:F)->R<()> where F:FnMut(u64,u64)->R<Vec<u8>>{
 if rate!=48000||frames==0||![96,128,192,256].contains(&kbps){return Err("Opus requiere 48 kHz y bitrate válido".into())}
 let channels=if ch==1{Channels::Mono}else{Channels::Stereo};let mut enc=Encoder::new(rate,channels,Application::Audio).map_err(err)?;
 enc.set_bitrate(Bitrate::Bits((kbps*1000) as i32)).map_err(err)?;enc.set_complexity(10).map_err(err)?;enc.set_vbr(true).map_err(err)?;enc.set_dtx(false).map_err(err)?;enc.set_force_channels(Some(channels)).map_err(err)?;
 let skip=enc.get_lookahead().map_err(err)? as u16;let end=frames+skip as u64;let serial=0x41534d52;let mut writer=PacketWriter::new(out);
 let mut head=b"OpusHead".to_vec();head.extend_from_slice(&[1,ch as u8]);head.extend_from_slice(&skip.to_le_bytes());head.extend_from_slice(&rate.to_le_bytes());head.extend_from_slice(&[0,0,0]);writer.write_packet(head,serial,PacketWriteEndInfo::EndPage,0).map_err(err)?;
 let vendor=b"ASMR Creator";let mut tags=b"OpusTags".to_vec();tags.extend_from_slice(&(vendor.len() as u32).to_le_bytes());tags.extend_from_slice(vendor);tags.extend_from_slice(&0u32.to_le_bytes());writer.write_packet(tags,serial,PacketWriteEndInfo::EndPage,0).map_err(err)?;
 let mut at=0u64;let mut packet=vec![0u8;4000];let mut samples=vec![0f32;960*ch as usize];while at<end{samples.fill(0.);let n=frames.saturating_sub(at).min(960);if n>0{let pcm=read(at,n)?;if pcm.len()!=n as usize*ch as usize*3{return Err("PCM incompleto".into())}for(i,x)in pcm.chunks_exact(3).enumerate(){samples[i]=read24(x)as f32;}}let bytes=enc.encode_float(&samples,&mut packet).map_err(err)?;at+=960;let last=at>=end;writer.write_packet(packet[..bytes].to_vec(),serial,if last{PacketWriteEndInfo::EndStream}else{PacketWriteEndInfo::NormalPacket},at.min(end)).map_err(err)?;}Ok(())
}
#[tauri::command]
pub async fn project_export_format(app:tauri::AppHandle,id:String,track:String,edit:Edit,levels:Option<Vec<StemLevel>>,format:String,kbps:u32)->R<String>{
 let(dir,rate,total)=session(&app,&id)?;validate(&edit,total)?;if !["wav","flac","opus"].contains(&format.as_str()){return Err("Formato inválido".into())}
 let ch=if levels.is_some(){2}else{track_info(&track)?};let clips=if ch==1{&edit.voice}else{&edit.binaural};let frames=duration(clips);if frames==0{return Err("Pista vacía".into())}
 let lv=levels.as_ref().map(|l|checked_levels(&dir,total,l)).transpose()?;let mut read=|at,n|if let Some(l)=&lv{render_stems(&dir,rate,total,l,clips,at,n)}else{render(&dir,rate,total,&track,clips,at,n)};
 let stamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_nanos();let name=format!("{}-{}.{}",if lv.is_some(){"remezcla"}else{"edicion"},stamp,format);let path=dir.join(&name);let temp=dir.join(format!("{}.partial",name));
 let result=(||->R<String>{let mut out=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(err)?;match format.as_str(){"flac"=>flac_write(&mut out,rate,ch,frames,&mut read)?,"opus"=>opus_write(&mut out,rate,ch,frames,kbps,&mut read)?,_=>{let bytes=frames.checked_mul(ch as u64*3).ok_or("Tamaño inválido")?;if bytes>u32::MAX as u64-37{return Err("WAV supera 4 GB; usa FLAC".into())}out.write_all(&header(rate,ch,bytes as u32)).map_err(err)?;let mut at=0;while at<frames{let n=(frames-at).min(rate as u64*2);out.write_all(&read(at,n)?).map_err(err)?;at+=n;}if bytes%2!=0{out.write_all(&[0]).map_err(err)?}}}out.sync_all().map_err(err)?;drop(out);fs::rename(&temp,&path).map_err(err)?;Ok(path.to_string_lossy().into_owned())})();if result.is_err(){let _=fs::remove_file(temp);}result
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn codecs_keep_duration_and_flac_samples(){let dir=std::env::temp_dir().join(format!("creator-codec-{}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));fs::create_dir(&dir).unwrap();let frames=5003u64;let pcm:Vec<i32>=(0..frames*2).map(|i|((i as i32*103)%400001)-200000).collect();let make=|at:u64,n:u64|->R<Vec<u8>>{Ok(pcm[(at*2)as usize..((at+n)*2)as usize].iter().flat_map(|x|x.to_le_bytes()[..3].to_vec()).collect())};
 let fp=dir.join("test.flac");{let mut out=File::create(&fp).unwrap();flac_write(&mut out,48000,2,frames,make).unwrap();}let mut reader=claxon::FlacReader::open(&fp).unwrap();assert_eq!(reader.streaminfo().bits_per_sample,24);assert_eq!(reader.streaminfo().samples,Some(frames));assert_eq!(reader.samples().collect::<Result<Vec<_>,_>>().unwrap(),pcm);
 let op=dir.join("test.opus");{let mut out=File::create(&op).unwrap();opus_write(&mut out,48000,2,frames,192,make).unwrap();}let mut reader=ogg::reading::PacketReader::new(File::open(&op).unwrap());let head=reader.read_packet().unwrap().unwrap();assert_eq!(&head.data[..8],b"OpusHead");let skip=u16::from_le_bytes([head.data[10],head.data[11]]) as u64;let mut end=0;while let Some(p)=reader.read_packet().unwrap(){end=p.absgp_page();}assert_eq!(end,frames+skip);drop(reader);drop(pcm);let _=fs::remove_dir_all(dir);
 }
}

