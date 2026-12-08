export function cameraPort(profile, storage, { grants = {}, masks = [] } = {}) {
  const buffer = [...storage];
  const events = [];
  const generation = buffer.map(() => 0);
  const receipts = [];
  let reads = 0;
  let writes = 0;
  let reserved = 0;
  let step = 0;
  const retained = new Map();

  function record(type, fields) {
    receipts.push({ sequence: receipts.length + 1, step, type, ...fields });
  }

  function address(index) {
    if (!Number.isInteger(index) || index < 0 || index >= buffer.length) {
      throw new Error('设备地址越界');
    }
  }

  function read(index) {
    address(index);
    if (reads >= profile.reads) throw new Error('读额度不足');
    reads++;
    events.push({ read: index });
    record('read', { valueGeneration: generation[index], index });
    return buffer[index];
  }

  function write(index, value) {
    address(index);
    if ([...retained.values()].some(({ indices }) => indices.includes(index))) {
      throw new Error('该物理地址仍属于已签出的视图');
    }
    if (writes >= profile.writes) throw new Error('写额度不足');
    const limit = 2 ** (profile.integerBits - 1);
    if (!Number.isInteger(value) || value < -limit || value >= limit) throw new Error('像素溢出');
    writes++;
    buffer[index] = value;
    generation[index]++;
    events.push({ write: index });
    record('write', { valueGeneration: generation[index], index });
  }

  function reserve(bytes) {
    if (!Number.isInteger(bytes) || bytes < 0 || reserved + bytes > profile.scratchBytes) {
      throw new Error('暂存额度不足');
    }
    reserved += bytes;
    events.push({ reserve: bytes });
    record('reserve', { bytes, resident: reserved });
  }

  function release(bytes) {
    if (!Number.isInteger(bytes) || bytes < 0 || bytes > reserved) throw new Error('释放范围无效');
    reserved -= bytes;
    events.push({ release: bytes });
    record('release', { bytes, resident: reserved });
  }

  function frame() {
    step++;
    for (const [view, entry] of retained) {
      if (entry.until < step) retained.delete(view);
    }
    reads = 0;
    writes = 0;
    events.push({ newFrame: true });
    record('frame', {});
  }

  function retain(view, indices, until) {
    if (retained.has(view) || !Number.isSafeInteger(until) || until < step) throw new Error('视图借用期不成立');
    indices.forEach(address);
    retained.set(view, { indices: [...indices], until });
    events.push({ retained: view, until, indices: [...indices] });
    record('retain', { view, until, positions: indices.map((index) => ({ index, valueGeneration: generation[index] })) });
  }

  function relocate(view, nextIndices, grant = null) {
    const existing = retained.get(view);
    if (!existing || existing.indices.length !== nextIndices.length) throw new Error('转存的已签视图不成立');
    nextIndices.forEach(address);
    if (Object.hasOwn(grants, view)) {
      const permission = grants[view].find(({ id, positions }) => id === grant
        && positions.every((address, index) => address === nextIndices[index])
        && positions.length === nextIndices.length);
      if (!permission) throw new Error('没有授权这个替代视图的写入承诺');
    }
    if (existing.indices.some((index, offset) => buffer[index] !== buffer[nextIndices[offset]])) {
      throw new Error('转存视图与原值不一致');
    }
    retained.set(view, { indices: [...nextIndices], until: existing.until });
    events.push({ relocated: view, indices: [...nextIndices] });
    record('relocate', {
      view, grant, from: [...existing.indices],
      to: nextIndices.map((index) => ({ index, valueGeneration: generation[index] })),
    });
  }

  function mask() {
    const row = masks[step];
    if (!row) throw new Error('当前采集窗口未收到掩码');
    record('mask', { row: [...row] });
    return [...row];
  }

  function sameValue(view, index, expected) {
    const protectedView = retained.get(view);
    if (!protectedView?.indices.includes(index)) throw new Error('没有可确认的旧借用地址');
    address(index);
    const matches = read(index) === expected;
    record('same-value', { view, index, valueGeneration: generation[index], matches });
    return matches;
  }

  function consume(view, offset) {
    const protectedView = retained.get(view);
    if (!protectedView || !Number.isInteger(offset) || offset < 0 || offset >= protectedView.indices.length) {
      throw new Error('该借用视图不再可读');
    }
    const index = protectedView.indices[offset];
    const value = read(index);
    record('consume', { view, offset, index, valueGeneration: generation[index] });
    return value;
  }

  const observations = { receipts: () => structuredClone(receipts) };
  const acquisition = { read, write, reserve, release, retain, relocate, mask, sameValue };
  const consumer = { read: consume };
  return { ...acquisition, acquisition, frame, events, observations, consumer, inspect: () => [...buffer] };
}
