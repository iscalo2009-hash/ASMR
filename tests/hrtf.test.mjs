import {test} from 'node:test';import assert from 'node:assert/strict';import {parsePack,nearest,resampleIR} from '../src/hrtf-pack.mjs';
function fixture(){const h=new TextEncoder().encode(JSON.stringify({rate:48000,taps:32,count:2})),b=new ArrayBuffer(8+h.length+2*(12+8*32)),v=new DataView(b);v.setUint32(0,0x31465248,true);v.setUint32(4,h.length,true);new Uint8Array(b,8,h.length).set(h);let o=8+h.length;for(const x of [-.2,.2]){for(const k of [x,0,0]){v.setFloat32(o,k,true);o+=4}for(let j=0;j<64;j++){v.setFloat32(o,j===0?.5:0,true);o+=4}}return b}
test('pack parser and nearest ear',()=>{const p=parsePack(fixture());assert.equal(p.count,2);assert.equal(nearest(p,[-.12,0,0]),0);assert.equal(nearest(p,[.12,0,0]),1);assert.equal(p.earIR(0,0)[0],.5)});
test('reject corrupt packs',()=>{assert.throws(()=>parsePack(fixture().slice(0,-1)));assert.throws(()=>parsePack(new ArrayBuffer(12)))});
test('resampling length and finite values',()=>{const x=Float32Array.from({length:32},(_,i)=>i===8?1:0);assert.deepEqual(resampleIR(x,48000,48000),x);const y=resampleIR(x,48000,96000);assert.equal(y.length,64);assert.ok(y.every(Number.isFinite));assert.ok(Math.abs(y[16]-.5)<1e-6)});
test('indexed search retains radial steps',()=>{const p={positions:new Float32Array([-.2,0,0,-.21,0,0,.2,0,0,.21,0,0])};assert.equal(nearest(p,[-.209,0,0]),1);assert.equal(nearest(p,[.201,0,0]),2);assert.equal(p.groups.length,2)});

test('magic matches Python HRF1 bytes',()=>{const b=new Uint8Array(fixture());assert.deepEqual(Array.from(b.slice(0,4)),[72,82,70,49])});
