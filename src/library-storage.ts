// User-imported files stay on this device. IndexedDB avoids localStorage audio size limits.
export type LocalSound={id:string;name:string;category:string;duration:number;blob:Blob;origin:string;loop:boolean};
function db():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open('creator-sound-library',1);r.onupgradeneeded=()=>r.result.createObjectStore('sounds',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);})}
async function request<T>(mode:IDBTransactionMode,fn:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const d=await db();try{return await new Promise<T>((resolve,reject)=>{const t=d.transaction('sounds',mode),r=fn(t.objectStore('sounds'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
export const localSounds=()=>request<LocalSound[]>('readonly',s=>s.getAll());
export const putSound=(v:LocalSound)=>request('readwrite',s=>s.put(v));
export const deleteSound=(id:string)=>request('readwrite',s=>s.delete(id));
