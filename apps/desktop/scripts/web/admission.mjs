// Wait for an idle worker before dispatching. Never retry an operation which might have reached Core.
export class AdmissionQueue {
  waiters = [];
  async enter(signal) {
    if (this.waiters.length >= 256 || signal?.aborted)
      throw new Error("请求队列已满或连接中断");
    const ticket = { signal, deadline: Date.now() + 45000 };
    this.waiters.push(ticket);
    const leave = () => {
      const i = this.waiters.indexOf(ticket);
      if (i !== -1) this.waiters.splice(i, 1);
      this.waiters[0]?.wake?.();
    };
    const wait = async (ms) => {
      if (signal?.aborted || Date.now() >= ticket.deadline)
        throw new Error("等待工作线程超时");
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", done);
          delete ticket.wake;
          resolve();
        };
        const timer = setTimeout(done, ms);
        ticket.wake = done;
        signal?.addEventListener("abort", done, { once: true });
      });
    };
    try {
      while (this.waiters[0] !== ticket) await wait(1000);
      if (signal?.aborted) throw new Error("连接中断");
      return { leave, wait };
    } catch (error) {
      leave();
      throw error;
    }
  }
}
