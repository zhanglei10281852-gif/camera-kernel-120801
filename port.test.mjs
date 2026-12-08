import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cameraPort } from './camera-port.mjs';

const sample = JSON.parse(await readFile(new URL('views.json', import.meta.url), 'utf8'));

test('移位结果的首地址与当前帧第二像素共用储区', () => {
  const port = cameraPort(sample.profiles.narrow, sample.storage);
  const old = port.read(sample.source.base + 1);
  port.write(sample.outputs.shifted.base, old + 1);
  assert.equal(port.read(sample.source.base + 1), old + 1);
  assert.throws(() => port.reserve(21), /额度/);
  port.reserve(20);
  port.release(20);
  assert.equal(sample.storage[1], old);
});
