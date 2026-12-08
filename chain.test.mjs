import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cameraPort } from './camera-port.mjs';

test('双输出的前后帧确实跨视图占用原有物理地址', async () => {
  const chain = JSON.parse(await readFile(new URL('chain.json', import.meta.url), 'utf8'));
  const [first, next] = chain.flows;
  assert.equal(first.writeReserve.base + 1, first.previous.base);
  assert.equal(first.writeContour.base, next.previous.base);
  assert.equal(first.writeReserve.base, next.current.base);
  const port = cameraPort(chain.profile.fast, chain.storage);
  const old = port.read(first.previous.base);
  port.write(first.writeReserve.base + 1, old + 1);
  port.frame();
  assert.equal(port.read(next.current.base + 1), old + 1);
  assert.notEqual(port.read(first.previous.base), old);
});
