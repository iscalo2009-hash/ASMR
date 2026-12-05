import {detailTarget} from './acoustic-control.mjs';
// The worker sends wet frames labelled by the corresponding original frame.
const HOP = 480;
const BUFFER_FRAMES = 10;
class RestorationProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = new Float32Array((BUFFER_FRAMES + 1) * HOP);
    this.returns = new Map();
    this.time = 0;
    this.amount = 0.85;
    this.protection=.9;this.adaptive=true;this.previousPower=0;this.slowPower=0;this.targetAmount=this.amount;
    this.mix = 0;
    this.pending = 0;
    this.missed = 0;
    this.port.onmessage = ({data}) => {
      if (data.port) {
        this.worker = data.port;
        this.worker.onmessage = ({data}) => {
          this.pending = Math.max(0,this.pending - 1);
          if (!data.wet) return;
          const oldest = Math.floor(this.time / HOP) - BUFFER_FRAMES;
          if (data.index >= oldest && data.index < oldest + BUFFER_FRAMES)
            this.returns.set(data.index, data.wet);
        };
      }
      if (Number.isFinite(data.amount)) this.amount = Math.max(0, Math.min(1, data.amount));
      if(Number.isFinite(data.protection))this.protection=Math.max(0,Math.min(1,data.protection));
      if(typeof data.adaptive==='boolean')this.adaptive=data.adaptive;
      if (data.failed) { this.worker?.close(); this.worker = null; this.returns.clear(); }
    };
  }
  process(inputs, outputs) {
    const voice = outputs[0][0], residual = outputs[1][0], source = inputs[0]?.[0];
    for (let i = 0; i < voice.length; i++, this.time++) {
      const index = Math.floor(this.time / HOP), offset = this.time % HOP;
      const pos = this.time % this.frames.length;
      this.frames[pos] = source?.[i] || 0;
      const read = index - BUFFER_FRAMES;
      if (!offset) {
        this.wet = this.returns.get(read);
        let p=0;if(read>=0){const at=(read%(BUFFER_FRAMES+1))*HOP;for(let j=0;j<HOP;j++)p+=this.frames[at+j]**2;p/=HOP;}
        this.slowPower+=(p-this.slowPower)*.025;
        this.targetAmount=this.adaptive?detailTarget(p,this.previousPower,this.slowPower,this.amount,this.protection):this.amount;this.previousPower=p;
        this.returns.delete(read - 1);
        if (read > 10 && this.worker) {
          this.missed = this.wet ? 0 : this.missed + 1;
          if (this.missed === 50) this.port.postMessage('stalled');
        }
      }
      const dry = read < 0 ? 0 : this.frames[(read % (BUFFER_FRAMES + 1)) * HOP + offset];
      const wet = this.wet?.[offset];
      this.mix += ((this.wet ? this.targetAmount : 0) - this.mix) * .004;
      const removed = Number.isFinite(wet) ? this.mix * (dry - wet) : 0;
      voice[i] = dry - removed;
      residual[i] = removed;
      if (offset === HOP - 1 && this.worker && this.pending < BUFFER_FRAMES) {
        const samples = this.frames.slice(pos + 1 - HOP, pos + 1);
        this.pending++;
        this.worker.postMessage({index, samples}, [samples.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('asmr-restoration', RestorationProcessor);
