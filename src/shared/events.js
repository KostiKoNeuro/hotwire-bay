// Event queue with envelope { type, seq, epoch, t, ...data } (ARCHITECTURE §4.6).
export function createEvents(getClock) {
  let seq = 0; let queue = [];
  return {
    emit(type, data) {
      const c = getClock();
      const e = Object.assign({ type, seq: ++seq, epoch: c.epoch, t: c.time }, data);
      queue.push(e);
      return e;
    },
    flush() { const q = queue; queue = []; return q; },
    peek() { return queue; },
    get seq() { return seq; },
  };
}
