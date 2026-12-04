import {SpectralNoise} from './noise-dsp.mjs';
class NoiseWorklet extends AudioWorkletProcessor{
 constructor(){super();this.dsp=new SpectralNoise(sampleRate);this.silence=new Float32Array(128);this.tick=0;this.port.onmessage=({data:m})=>{if(m.type==='calibrate')this.dsp.calibrate(3);if(m.type==='settings'){this.dsp.strength=Math.min(1,Math.max(0,m.strength));this.dsp.protect=Math.min(1,Math.max(0,m.protect));}}}
 process(inputs,outputs){const a=outputs[0][0],b=outputs[1][0];if(!a||!b)return true;const input=inputs[0]?.[0];if(!input&&this.silence.length!==a.length)this.silence=new Float32Array(a.length);this.dsp.process(input||this.silence,a,b);if(this.dsp.finished){this.dsp.finished=false;this.port.postMessage({type:'ready'})}if(++this.tick>=38){this.tick=0;this.port.postMessage({type:'level',db:10*Math.log10(Math.max(1e-12,this.dsp.level)),remaining:this.dsp.cal*this.dsp.h/sampleRate})}return true}
}
registerProcessor('asmr-noise',NoiseWorklet);