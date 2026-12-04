import {test} from 'node:test';import assert from 'node:assert/strict';import {neuralGuidance} from '../public/neural-guidance.mjs';
test('zero strength and invalid or silent inputs are neutral',()=>{assert.equal(neuralGuidance(1,0,0,0),1);assert.equal(neuralGuidance(0,0,1,0),1);assert.equal(neuralGuidance(NaN,0,1,0),1);assert.equal(neuralGuidance(1,2,1,0),1)});
test('neural guidance is bounded and protection attenuates it',()=>{assert.equal(neuralGuidance(1,0,1,0),1.65);assert.ok(neuralGuidance(1,0,1,1)<neuralGuidance(1,0,1,0));assert.ok(neuralGuidance(.01,.001,.55,.8)>1)});
