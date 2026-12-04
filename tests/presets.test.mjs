import {test} from 'node:test';import assert from 'node:assert/strict';import {presets,constrain,microOffset} from '../src/presets.mjs';
test('presets have safe source positions',()=>{for(const p of presets){assert.ok(Math.hypot(...p.position)>=.115);assert.ok(p.volume>=0&&p.volume<=1);assert.deepEqual(constrain(p.position),p.position)}});
test('head exclusion and finite bounds',()=>{for(const p of [[0,0,0],[.02,.01,0],[5,-4,9]]){const q=constrain(p);assert.ok(q.every(Number.isFinite));assert.ok(Math.hypot(...q)>=.114999);assert.ok(q.every(v=>Math.abs(v)<=.9))}});
test('stationary preset stays stationary',()=>assert.deepEqual(microOffset(13,0).map(v=>v+0),[0,0,0]));
