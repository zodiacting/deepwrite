import { AdmissionQueue } from "./admission.mjs";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Worker } from "node:worker_threads";
import { methods } from "./methods.mjs";

const unavailable = () => new Error("写作服务暂时不可用，请稍后重试。");
export function userKey(owner) {
  if (typeof owner !== "string" || owner.length > 200 || !owner.trim())
    throw unavailable();
  return createHash("sha256").update(owner).digest("hex");
}
// Idle browser tabs only keep a bounded event log, never a worker or a database open.
class EventLog {
  listeners = new Set();
  history = [];
  bytes = 0;
  cursor = 0;
  instance = randomUUID();
  lastUse = Date.now();
  publish(event) {
    this.lastUse = Date.now();
    const size = Buffer.byteLength(JSON.stringify(event));
    this.history.push({ id: ++this.cursor, event, size });
    this.bytes += size;
    while (
      this.history.length > 512 ||
      (this.bytes > 4194304 && this.history.length > 1)
    )
      this.bytes -= this.history.shift().size;
    for (const notify of [...this.listeners]) notify();
  }
  wake() {
    for (const notify of [...this.listeners]) notify();
  }
  async events(position, signal) {
    if (this.listeners.size >= 12) throw unavailable();
    if (
      position?.instance === this.instance &&
      position.cursor === this.cursor &&
      !signal?.aborted
    ) {
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          this.listeners.delete(done);
          signal?.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, 18000);
        this.listeners.add(done);
        signal?.addEventListener("abort", done, { once: true });
      });
    }
    const reset =
      position?.instance !== this.instance ||
      !Number.isSafeInteger(position?.cursor) ||
      position.cursor < this.cursor - this.history.length ||
      position.cursor > this.cursor;
    return {
      instance: this.instance,
      cursor: this.cursor,
      reset,
      events: reset
        ? []
        : this.history.filter((e) => e.id > position.cursor).map((e) => e.event)
    };
  }
}
class Account {
  pending = new Map();
  lastUse = Date.now();
  constructor(directory, owner, origin, log, onExit) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (realpathSync(directory) !== directory) throw unavailable();
    this.worker = new Worker(new URL("./worker.js", import.meta.url), {
      workerData: { directory, owner, origin },
      env: {
        MAOMAOXIEZUO_USER_DATA_PATH: directory,
        NODE_ENV: "production",
        HOME: directory
      }
    });
    this.worker.on("message", ({ id, event, ok, error, value }) => {
      if (event) {
        log.publish(event);
        return;
      }
      const task = this.pending.get(id);
      if (!task) return;
      this.pending.delete(id);
      clearTimeout(task.timer);
      if (ok) task.resolve(value);
      else
        task.reject(
          Object.assign(new Error(error.message), { code: error.code })
        );
    });
    this.worker.on("error", (error) =>
      console.error("Writing worker stopped", error.name, error.code)
    );
    this.worker.once("exit", () => {
      for (const { timer, reject } of this.pending.values()) {
        clearTimeout(timer);
        reject(unavailable());
      }
      this.pending.clear();
      onExit();
    });
  }
  call(method, args, grant) {
    if (method !== "close" && this.pending.size >= 64) throw unavailable();
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(
        () => {
          this.pending.delete(id);
          reject(unavailable());
        },
        method === "close" ? 10000 : 180000
      );
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ method, id, args, grant });
    });
  }
  stop() {
    this.closing = true;
    this.stopped ??= this.call("close", []).finally(() =>
      this.worker.terminate()
    );
    return this.stopped;
  }
}
export class WritingPool {
  accounts = new Map();
  copying = new Map();
  queue = new AdmissionQueue();
  logs = new Map();
  constructor(root, origin, limit = 8) {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    this.root = realpathSync(root);
    this.origin = origin;
    this.limit = limit;
    // The lock lives on the same local volume as the workspaces. SQLite releases it even on a crash.
    this.lock = new DatabaseSync(join(this.root, ".writing-lock.sqlite"));
    try {
      this.lock.exec("BEGIN IMMEDIATE");
    } catch {
      this.lock.close();
      throw new Error(
        "This writing volume already has a writer or is unavailable"
      );
    }

    this.interval = setInterval(() => {
      void this.reap();
    }, 60000);
    this.interval.unref();
  }
  async run(owner, method, args = [], grant, signal) {
    const key = userKey(owner);
    if (
      (method !== "events" && !methods.includes(method)) ||
      !Array.isArray(args) ||
      args.length > 10
    )
      throw new Error("不支持的网页操作");
    if (this.closing) throw unavailable();
    let log = this.logs.get(key);
    if (!log) {
      if (this.logs.size >= Math.max(256, this.limit * 4)) throw unavailable();
      log = new EventLog();
      this.logs.set(key, log);
    }
    log.lastUse = Date.now();
    let user = this.accounts.get(key);
    if (method === "events") {
      if (grant && user && !user.closing)
        user.worker.postMessage({ method: "renew", grant });
      return log.events(args[0], signal);
    }

    if (this.copying.has(key)) {
      await this.copying.get(key);
      if (this.closing || signal?.aborted) throw unavailable();
      user = this.accounts.get(key);
    }
    if (!user || user.closing) {
      const slot = await this.queue.enter(signal);
      try {
        while (!this.closing && !signal?.aborted) {
          if (this.copying.has(key)) {
            await slot.wait(35);
            continue;
          }
          user = this.accounts.get(key);
          if (user && !user.closing) break;
          if (!user && this.accounts.size < this.limit) {
            user = new Account(
              join(this.root, key),
              owner,
              this.origin,
              log,
              () => this.accounts.delete(key)
            );
            this.accounts.set(key, user);
            break;
          }
          const candidates = [...this.accounts.values()]
            .filter(
              (other) =>
                !other.closing &&
                !other.pending.size &&
                !other.importing &&
                Date.now() - other.lastUse > 100
            )
            .sort((a, b) => a.lastUse - b.lastUse);
          let freed = false;
          for (const other of candidates) {
            if (await this.retire(other)) {
              freed = true;
              break;
            }
          }
          if (!freed) await slot.wait(35);
        }
        if (!user || user.closing || this.closing || signal?.aborted)
          throw unavailable();
      } finally {
        slot.leave();
      }
    }
    user.lastUse = Date.now();

    if (user.importing) throw unavailable();
    if (
      [
        "migration.importProject",
        "migration.restoreProject",
        "migration.exportWorkspace"
      ].includes(method)
    ) {
      if (user.pending.size) throw unavailable();
      user.importing = true;
      try {
        if (
          !(await user.call("idle", [
            method === "migration.importProject" ? "import" : "workspace"
          ]))
        )
          throw unavailable();
        return await user.call(method, args, grant);
      } finally {
        user.importing = false;
      }
    }
    return user.call(method, args, grant);
  }
  // Check and retire an idle account, then prevent it from reopening during its copy.
  // An active model, import or write is never stopped for a snapshot.
  async copyWhenIdle(key, copy) {
    if (this.closing || this.copying.has(key)) return false;
    const account = this.accounts.get(key);
    if (account && !(await this.retire(account))) return false;
    if (this.closing || this.accounts.has(key) || this.copying.has(key))
      return false;
    const { promise, resolve } = Promise.withResolvers();
    this.copying.set(key, promise);
    try {
      await copy();
      return true;
    } finally {
      this.copying.delete(key);
      resolve();
    }
  }
  async retire(account) {
    if (account.closing || account.pending.size || account.importing)
      return false;
    const stamp = account.lastUse;
    if (
      !(await account.call("idle", []).catch(() => false)) ||
      account.closing ||
      account.lastUse !== stamp ||
      account.pending.size ||
      account.importing
    )
      return false;
    account.closing = true;
    await account.stop().catch(() => {});
    return true;
  }
  async reap() {
    for (const account of this.accounts.values())
      if (Date.now() - account.lastUse >= 600000) await this.retire(account);
    for (const [key, log] of this.logs)
      if (
        !this.accounts.has(key) &&
        !log.listeners.size &&
        Date.now() - log.lastUse >= 600000
      )
        this.logs.delete(key);
  }
  async close() {
    if (this.closing) return this.closing;
    clearInterval(this.interval);
    for (const log of this.logs.values()) log.wake();
    this.closing = Promise.allSettled([
      ...this.copying.values(),
      ...[...this.accounts.values()].map((account) => account.stop())
    ]).finally(() => this.lock.close());
    return this.closing;
  }
}
