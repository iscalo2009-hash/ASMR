import {invoke} from '@tauri-apps/api/core';
import type {RecordingInfo} from './disk-recorder';
export type Clip={id:string;start:number;end:number;gain:number;fade_in:number;fade_out:number};
export type Edit={version:1;name:string;voice:Clip[];binaural:Clip[]};
export type Entry={id:string;rate:number;frames:number;seconds:number;state:string};
export type Project={recording:RecordingInfo;events:any[];eventsTruncated:boolean;edit:Edit|null};
export type Track='voz'|'binaural';
export const listProjects=()=>invoke<Entry[]>('project_list');
export const openProject=(id:string)=>invoke<Project>('project_open',{id});
export const recoverProject=(id:string)=>invoke<RecordingInfo>('project_recover',{id});
export const saveProject=(id:string,edit:Edit)=>invoke<string>('project_save',{id,edit});
export const exportProject=(id:string,track:Track,edit:Edit)=>invoke<string>('project_export',{id,track,edit});
export const projectAudio=(id:string,track:Track,edit:Edit,offset:number,count:number)=>invoke<string>('project_audio',{id,track,edit,offset,count});
export const projectPeaks=(id:string,track:Track,start:number,end:number,bins=768)=>invoke<[number,number][]>('project_peaks',{id,track,start,end,bins});

export type ExportFormat='wav'|'flac'|'opus';
export const exportFormat=(id:string,track:Track,edit:Edit,format:ExportFormat,kbps=192,levels?:{slot:number,gain:number}[])=>invoke<string>('project_export_format',{id,track,edit,format,kbps,levels:levels??null});
