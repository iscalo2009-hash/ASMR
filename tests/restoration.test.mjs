import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import { detailTarget,tailGain } from '../public/acoustic-control.mjs';
import { DeepFilter } from '@lofcz/deepfilternet-web';

test('bundled CPU model preserves the measured three-frame alignment',async()=>{
  const wasmUrl = fs.readFileSync(new URL(import.meta.resolve('@lofcz/deepfilternet-web/df_bg.wasm')));
  const model = fs.readFileSync(new URL('../public/models/restoration.tar.gz',import.meta.url));
  const df = await DeepFilter.create({wasmUrl,model,attenuationLimit:6});
  try {
    assert.equal(df.frameLength,480);
    const input=new Float32Array(480*100), output=new Float32Array(input.length);
    let seed=55;
    for(let i=0;i<input.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      input[i]=.05*(seed/2**32-.5);
    }
    for(let i=0;i<input.length;i+=480) output.set(df.process(input.subarray(i,i+480)),i);
    const corr=Array.from({length:7},(_,lag)=>{
      let sum=0;
      for(let i=4800;i<input.length-7*480;i++) sum+=input[i]*output[i+480*lag];
      return sum;
    });
    assert.equal(corr.indexOf(Math.max(...corr)),3);
    assert.ok(corr[3]>10*Math.max(...corr.filter((_,i)=>i!==3).map(Math.abs)));
  } finally { df.destroy(); }
});

test('aligned voice and stationary residual reconstruct the delayed input across render blocks',()=>{
  let Processor;
  vm.runInNewContext(fs.readFileSync(new URL('../public/restoration-worklet.js',import.meta.url),'utf8').replace(/^import [^\r\n]*;\r?\n/,''),{
    detailTarget,
    AudioWorkletProcessor:class {port={postMessage(){}};},
    registerProcessor:(_,ctor)=>{Processor=ctor}
  });
  const node=new Processor(), blocks=new Map();
  const worker={postMessage({index,samples}){
    blocks.set(index,samples);
    const older=blocks.get(index-3);
    worker.onmessage({data:{index:index-3,wet:older?.map(x=>x*.5)}});
    blocks.delete(index-3);
  }};
  node.port.onmessage({data:{port:worker,amount:.8}});
  let removed=0;
  for(let t=0;t<24000;t+=128){
    const src=Float32Array.from({length:128},(_,i)=>Math.sin((i+t)*.11)*.1);
    const voice=new Float32Array(128),noise=new Float32Array(128);
    node.process([[src]],[[voice],[noise]]);
    for(let j=0;j<128;j++){
      const expected=t+j<4800?0:Math.sin((t+j-4800)*.11)*.1;
      assert.ok(Math.abs(voice[j]+noise[j]-expected)<2e-7);
      removed+=Math.abs(noise[j]);
    }
  }
  assert.ok(removed>10);
});

// The 6 dB runtime still has to satisfy the measured alignment test above.

test('conservative detail and room guards',()=>{assert.equal(tailGain(1,4,.01,1,.5,1,0),1);assert.equal(tailGain(1,4,.01,1,0,0,0),1);assert.ok(tailGain(1,4,.01,1,0,1,0)>=10**(-2/20));assert.ok(detailTarget(1,.01,.01,.85,1)<.85);assert.equal(detailTarget(1,1,1,.85,1),.85)});
