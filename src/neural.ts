import {loadRnnoise,RnnoiseWorkletNode} from '@sapphi-red/web-noise-suppressor';
import workletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url';
import wasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url';
import simdUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url';
export async function createNeural(ctx:AudioContext){
 if(ctx.sampleRate!==48000)throw Error('RNNoise requiere 48 kHz');
 const wasmBinary=await loadRnnoise({url:wasmUrl,simdUrl});
 await ctx.audioWorklet.addModule(workletUrl);
 return new RnnoiseWorkletNode(ctx,{wasmBinary,maxChannels:1});
}
