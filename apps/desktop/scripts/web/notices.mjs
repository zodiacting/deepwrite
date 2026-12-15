/* global document, window */
export function taskNotice({ type, payload }) {
  if (
    !document.hidden ||
    window.Notification?.permission !== "granted" ||
    !["agent.message_completed", "agent.error"].includes(type) ||
    !payload?.runId ||
    payload.parentToolCallId ||
    payload.subagentRunId
  )
    return;
  try {
    const english = document.documentElement.lang.startsWith("en");
    const message =
      type === "agent.error"
        ? english
          ? "Task interrupted"
          : "任务已中断"
        : english
          ? "Task completed"
          : "任务已完成";
    const notice = new window.Notification("毛毛写作", {
      body: message,
      tag: "writing-" + payload.runId
    });
    notice.onclick = () => {
      window.focus();
      notice.close();
    };
  } catch {
    /* Unsupported system notifications must never interrupt the event stream. */
  }
}
export function portalAnnouncements() {
  let cached,
    until = 0;
  async function load() {
    const response = await fetch("/api/xs-web/announcements", {
      cache: "no-store",
      headers: { "x-xs-protocol-version": "7" }
    });
    if (!response.ok) throw new Error("公告暂时无法加载");
    const { data } = await response.json();
    const history = [];
    for (const item of data.slice(0, 100)) {
      const date = new Date(item.createdAt);
      const text = [item.title, item.content]
        .filter((value) => typeof value === "string" && value.trim())
        .join("\n")
        .trim();
      if (!text || !Number.isFinite(date.valueOf())) continue;
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`${item.id}\n${text}`)
      );
      const revision = Array.from(new Uint8Array(hash), (byte) =>
        byte.toString(16).padStart(2, "0")
      ).join("");
      history.push({
        revision,
        receivedAt: date.toISOString(),
        messages: [text]
      });
    }
    return {
      history,
      desktopRevision: history[0]?.revision ?? "0".repeat(64),
      desktopMessages: [],
      modelMessages: [],
      shouldShowDesktop: false
    };
  }
  return {
    get() {
      if (!cached || Date.now() > until) {
        until = Date.now() + 60000;
        cached = load().catch((error) => {
          cached = undefined;
          throw error;
        });
      }
      return cached;
    }
  };
}
