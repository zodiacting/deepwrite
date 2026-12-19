/* global document, window, location */
import { portalAnnouncements, taskNotice } from "./notices.mjs";
import { projectFile, projectLimits } from "./project-files.mjs";
import { previewProfile } from "./profile-preview.mjs";
import {
  conversationDownload,
  browserDiagnostics
} from "./local-downloads.mjs";
import { fileCall } from "./browser-files.mjs";
import { methods } from "./methods.mjs";
const endpoint = "/api/portal/writing";
const csrf = () =>
  document.cookie.match(/(?:^|;\s*)xs_csrf_token=([^;]+)/)?.[1] || "";
function scopedStorage(store, account) {
  const prefix = `writing:${account}:`;
  const keys = () => Object.keys(store).filter((key) => key.startsWith(prefix));
  return {
    get length() {
      return keys().length;
    },
    key: (index) => keys()[index]?.slice(prefix.length) ?? null,
    getItem: (key) => store.getItem(prefix + key),
    setItem: (key, value) => store.setItem(prefix + key, value),
    removeItem: (key) => store.removeItem(prefix + key),
    clear: () => keys().forEach((key) => store.removeItem(key))
  };
}
function warn(message) {
  let notice = document.querySelector("#writing-service-message");
  if (!notice) {
    notice = document.createElement("aside");
    notice.id = "writing-service-message";
    notice.setAttribute("role", "alert");
    notice.style.cssText =
      "position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#57351f;color:white;padding:12px 20px;border-radius:12px;z-index:99999999;font-size:14px";
    document.body.append(notice);
  }
  notice.textContent = message;
}
async function start() {
  let result = await fetch(endpoint, { cache: "no-store" });
  if (result.status === 401) {
    const sync = await fetch("/api/portal/auth/session-sync", {
      method: "POST"
    });
    if (sync.ok) result = await fetch(endpoint, { cache: "no-store" });
    if (result.status === 401) {
      location.replace("/zh/login?callbackUrl=%2Fwriting%2F");
      return;
    }
  }
  if (!result.ok) throw new Error("工作台暂时无法连接，请刷新重试。");
  const { account, user } = await result.json();
  if (!account || !user) throw new Error("请重新登录。");
  Object.defineProperty(window, "localStorage", {
    value: scopedStorage(localStorage, account)
  });
  document.documentElement.dataset.writing = "web";
  document.documentElement.dataset.writingAccount = account;
  const build = document.querySelector('meta[name="writing-build"]')?.content;
  let notifications = false;
  let suspended = false,
    pending = 0;
  async function call(method, args = []) {
    const polling = method === "events";
    if (suspended) throw new Error("登录状态已变更");
    if (!polling) pending++;
    try {
      const body = JSON.stringify({ method, args });
      const response = await fetch(endpoint, {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "x-xs-csrf-token": csrf(),
          ...(build ? { "x-writing-build": build } : {}),
          "x-writing-account": account
        },
        body,
        keepalive: document.hidden && !polling && new Blob([body]).size < 50000
      });
      if ([401, 403, 409].includes(response.status)) {
        suspended = true;
        warn("登录状态已变化。请先复制未保存的文字，重新登录后再刷新。");
        throw new Error("登录状态已变化");
      }
      if (!response.ok)
        throw new Error(
          response.status === 413
            ? "内容太大，请分批处理。"
            : "写作服务暂不可用，请稍后重试。"
        );
      const data = await response.json();
      if (data.error?.code === "writing.release_changed") {
        suspended = true;
        warn(data.error.message);
      }
      if (!data.ok)
        throw Object.assign(new Error(data.error?.message || "写作操作失败"), {
          code: data.error?.code
        });
      if (
        method === "generalSettings.save" ||
        method === "generalSettings.list"
      ) {
        notifications = Boolean(data.value.settings.taskNotification);
        if (notifications && window.Notification?.permission !== "granted")
          data.value.settings.taskNotification = false;
      }
      return data.value;
    } finally {
      if (!polling) pending--;
    }
  }
  const api = Object.create(null);
  for (const method of methods) {
    const keys = method.split("."),
      name = keys.pop();
    const ns = keys.reduce(
      (obj, key) => (obj[key] ??= Object.create(null)),
      api
    );
    ns[name] = (...args) => fileCall(call, method, args);
  }
  const pendingReplies = new Set();
  api.conversationPersistence.history.recoverReply = async (query) => {
    pendingReplies.add(query.runId);
    const reply = await call("conversationPersistence.history.recoverReply", [
      query
    ]);
    if (!reply?.running) pendingReplies.delete(query.runId);
    return reply?.running ? null : reply;
  };
  // Obtain the event cursor before the first run can be launched.
  let position = await call("events");
  const listeners = new Set(),
    flushers = new Set();
  const flush = (mode = "close") =>
    Promise.all([...flushers].map((handler) => handler(mode)));
  async function receive() {
    while (!suspended) {
      try {
        const { events, cursor, instance, reset } = await call("events", [
          position
        ]);
        position = { cursor, instance };
        if (reset)
          warn("写作服务已重新连接。请保存当前编辑后刷新，核对任务记录。");
        for (const event of events) {
          if (notifications && !suspended) taskNotice(event);
          if (
            ["agent.message_completed", "agent.error"].includes(event.type) &&
            pendingReplies.delete(event.payload.runId)
          )
            warn(
              event.type === "agent.message_completed"
                ? "离开期间的回复已完成。请先保存当前编辑，再重新打开对话查看。"
                : "离开期间的生成已停止，请检查会话。"
            );
          for (const listener of listeners) listener(event);
        }
      } catch {
        if (!suspended)
          await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }
  Object.assign(api.migration, { previewProfile, projectFile, projectLimits });
  api.events = {
    subscribe(handler) {
      listeners.add(handler);
      return () => listeners.delete(handler);
    }
  };
  api.conversationPersistence.onBeforeClose = (handler) => {
    flushers.add(handler);
    return () => flushers.delete(handler);
  };
  api.appAlerts = portalAnnouncements();
  api.conversationExport = conversationDownload();
  api.system = {
    exportDiagnostics: async () => browserDiagnostics(build, pending, suspended)
  };
  api.workspaceDirectory = { list: async () => ({ path: "云端工作区" }) };
  api.maomaoAuth = {
    getStatus: async () => ({
      success: true,
      data: { authenticated: true, user }
    }),
    async logout() {
      await flush();
      const reply = await fetch("/api/portal/auth/logout", {
        method: "POST",
        headers: { "x-xs-csrf-token": csrf() }
      });
      if (!reply.ok) throw new Error("退出失败");
      suspended = true;
      location.replace("/");
      return { success: true };
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !suspended)
      void flush("checkpoint").catch(() =>
        warn("有内容未保存，请检查网络后重试。")
      );
  });
  window.addEventListener("beforeunload", (event) => {
    if (pending) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  Object.defineProperty(window, "maomaoxiezuo", { value: api });
  void receive();
  await import("../../src/renderer/src/main.ts");
}
void start().catch(() =>
  warn("毛毛写作暂时无法连接，请确认已登录并刷新页面。")
);
