export async function connectRestoration(ctx: AudioContext, input: AudioNode, dsp: AudioWorkletNode,
  ambient: AudioNode, monitor: AudioNode, amount: number, failed: () => void, neuralMode='cpu', onBackend:(s:string)=>void=()=>{}) {
  if (ctx.sampleRate !== 48000) throw Error('DeepFilterNet3 requiere 48 kHz');
  await ctx.audioWorklet.addModule(import.meta.env.BASE_URL + 'restoration-worklet.js');
  const worker = new Worker(new URL('./restoration-worker.ts', import.meta.url), {type:'module'});
  const channel = new MessageChannel();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('DeepFilterNet3 tardó demasiado en iniciar')), 45000);
      worker.onmessage = ({data}) => { clearTimeout(timer); if(data?.ready){onBackend(data.backend);resolve();}else reject(Error('Error DeepFilterNet3')); };
      worker.onerror = () => { clearTimeout(timer); reject(Error('Runtime no disponible')); };
      worker.postMessage({port:channel.port2, neuralMode,modelUrl:new URL(import.meta.env.BASE_URL + 'models/restoration.tar.gz',location.href).href}, [channel.port2]);
    });
    const node = new AudioWorkletNode(ctx,'asmr-restoration',{numberOfOutputs:2,outputChannelCount:[1,1],channelCount:1,channelCountMode:'explicit'});
    const aligned = ctx.createDelay();
    aligned.delayTime.value = 1024 / ctx.sampleRate; // SpectralNoise overlap-add delay
    let active = true;
    function fallback() {
      if (!active) return;
      active = false;
      input.disconnect(node); node.disconnect(); aligned.disconnect(); worker.terminate();
      input.connect(dsp); failed();
    }
    node.onprocessorerror = fallback;
    node.port.onmessage = ({data}) => { if (data === 'stalled') fallback(); };
    worker.onmessage = ({data}) => { if (data === 'failed') fallback();else if(data?.backend)onBackend(data.backend); };
    worker.onerror = fallback;
    node.port.postMessage({port:channel.port1, amount}, [channel.port1]);
    input.connect(node);
    node.connect(dsp,0,0);
    node.connect(aligned,1);
    aligned.connect(ambient);
    aligned.connect(monitor);
    return node;
  } catch(error) { worker.terminate(); channel.port1.close(); throw error; }
}
