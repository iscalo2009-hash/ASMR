use serde::{Deserialize,Serialize};
use tauri::{AppHandle,Manager,State};
use tauri_plugin_updater::UpdaterExt;
use crate::recording::{Recorder,OfflineRecorder};
const CHANNEL:&str="https://github.com/iscalo2009-hash/ASMR/releases/download/creator-update-channel/latest.json";
const RELEASES:&str="https://github.com/iscalo2009-hash/ASMR/releases";
const API:&str="https://api.github.com/repos/iscalo2009-hash/ASMR/releases?per_page=30";
fn version(s:&str)->Option<(u32,u32,u32)>{let s=s.strip_prefix('v').unwrap_or(s).split('-').next()?;let mut p=s.split('.');let v=(p.next()?.parse().ok()?,p.next()?.parse().ok()?,p.next()?.parse().ok()?);if p.next().is_some(){None}else{Some(v)}}
fn key()->Option<&'static str>{option_env!("CREATOR_UPDATE_PUBLIC_KEY").filter(|s|!s.trim().is_empty())}
#[derive(Deserialize)]
struct Asset{name:String}
#[derive(Deserialize)]
struct Release{tag_name:String,draft:bool,assets:Vec<Asset>}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct UpdateInfo{current:String,available:Option<String>,signed:bool}
#[tauri::command]
pub async fn creator_check_update(app:AppHandle)->Result<UpdateInfo,String>{
 let current=app.package_info().version.to_string();
 let now=version(&current).ok_or("Versión actual inválida")?;
 let client=reqwest::Client::builder().user_agent("ASMR-Creator-Updates").timeout(std::time::Duration::from_secs(15)).build().map_err(|e|e.to_string())?;
 let list:Vec<Release>=client.get(API).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
 let available=list.iter().filter(|r|!r.draft&&r.assets.iter().any(|a|a.name.starts_with("ASMR-Creator-")&&a.name.ends_with("-Windows-x64-Setup.exe"))).filter_map(|r|version(&r.tag_name)).filter(|v|*v>now).max().map(|v|format!("{}.{}.{}",v.0,v.1,v.2));
 let signed=if let Some(pubkey)=key(){let url=url::Url::parse(CHANNEL).map_err(|e|e.to_string())?;match app.updater_builder().pubkey(pubkey).endpoints(vec![url]).map_err(|e|e.to_string())?.build(){Ok(updater)=>matches!(updater.check().await,Ok(Some(_))),Err(_)=>false}}else{false};
 Ok(UpdateInfo{current,available,signed})
}
#[tauri::command]
pub fn creator_open_releases()->Result<(),String>{std::process::Command::new("explorer.exe").arg(RELEASES).spawn().map(|_|()).map_err(|e|e.to_string())}
#[tauri::command]
pub async fn creator_install_update(app:AppHandle,recording:State<'_,Recorder>,offline:State<'_,OfflineRecorder>,automatic:State<'_,crate::automatic::AutoState>)->Result<(),String>{
 if recording.busy()||offline.busy()||automatic.busy(){return Err("Termina la sesión antes de actualizar".into())}
 let pubkey=key().ok_or("Este instalador no contiene una clave de actualización; usa GitHub Releases")?;
 let url=url::Url::parse(CHANNEL).map_err(|e|e.to_string())?;
 let update=app.updater_builder().pubkey(pubkey).endpoints(vec![url]).map_err(|e|e.to_string())?.build().map_err(|e|e.to_string())?.check().await.map_err(|e|e.to_string())?.ok_or("No hay actualización firmada")?;
 let data=update.download(|_,_|{},||{}).await.map_err(|e|e.to_string())?;
 if recording.busy()||offline.busy()||automatic.busy(){return Err("Se inició una grabación; instalación cancelada".into())}
 update.install(data).map_err(|e|e.to_string())?;
 Ok(())
}
#[cfg(test)]mod tests{use super::*;#[test]fn versions(){assert!(version("v1.0.10-rc.40")>version("1.0.2"));assert_eq!(version("creator-update-channel"),None);assert_eq!(version("v1.0.2.4"),None);}}
