export function cameraPort(profile, storage) {
  const buffer = [...storage];
  const events = [];
  let reads = 0;
  let writes = 0;
  let reserved = 0;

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
    return buffer[index];
  }

  function write(index, value) {
    address(index);
    if (writes >= profile.writes) throw new Error('写额度不足');
    const limit = 2 ** (profile.integerBits - 1);
    if (!Number.isInteger(value) || value < -limit || value >= limit) throw new Error('像素溢出');
    writes++;
    buffer[index] = value;
    events.push({ write: index });
  }

  function reserve(bytes) {
    if (!Number.isInteger(bytes) || bytes < 0 || reserved + bytes > profile.scratchBytes) {
      throw new Error('暂存额度不足');
    }
    reserved += bytes;
    events.push({ reserve: bytes });
  }

  function release(bytes) {
    if (!Number.isInteger(bytes) || bytes < 0 || bytes > reserved) throw new Error('释放范围无效');
    reserved -= bytes;
    events.push({ release: bytes });
  }

  function frame() {
    reads = 0;
    writes = 0;
    events.push({ newFrame: true });
  }

  return { read, write, reserve, release, frame, events, inspect: () => [...buffer] };
}
