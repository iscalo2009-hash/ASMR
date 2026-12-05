import {DeepFilter} from '@lofcz/deepfilternet-web';
import wasmUrl from '@lofcz/deepfilternet-web/df_bg.wasm?url';
import {RoomPrediction} from './offline-room.mjs';
import {OfflineDF} from './offline-df.mjs';
let df:Awaited<ReturnType<typeof DeepFilter.create>>|undefined;
let stream:OfflineDF|undefined;let room:RoomPrediction|undefined;
self.onmessage=async({data:m})=>{try{
 if(m.type==='init'){if(df)throw Error('Ya iniciado');const r=await fetch(m.url);if(!r.ok)throw Error('Modelo no disponible');df=await DeepFilter.create({wasmUrl,model:new Uint8Array(await r.arrayBuffer()),attenuationLimit:m.limit===12?12:6});if(df.frameLength!==480)throw Error('Modelo incompatible');stream=new OfflineDF(df,m.amount,m.protect);room=m.room>0?new RoomPrediction(m.room):undefined;self.postMessage({ok:true});return;}
 if(!stream)throw Error('Modelo sin iniciar');let samples=m.type==='finish'?stream.finish():stream.push(m.samples);if(room){samples=room.push(samples);if(m.type==='finish'){const tail=room.finish(),all=new Float32Array(samples.length+tail.length);all.set(samples);all.set(tail,samples.length);samples=all;room=undefined;}}
 if(m.type==='finish'){df?.destroy();df=undefined;stream=undefined;}
 self.postMessage({ok:true,samples},[samples.buffer]);
 }catch(e){self.postMessage({ok:false,error:String(e)});}
};
