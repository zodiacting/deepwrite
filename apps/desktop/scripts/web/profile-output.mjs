// Offline converter. Only selected preference files and conversation rows are read.
import { DatabaseSync } from "node:sqlite";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { JsonNodes } from "../../src/utilities/conversation-storage/json-nodes.ts";
import { Statements } from "../../src/utilities/conversation-storage/schema.ts";
import { GeneralSettingsStore } from "../../src/main/general-settings-store.ts";
import { AppearanceConfigStore } from "../../src/main/appearance-config-store.ts";
import { WorkspaceAgentConfigStore } from "../../src/main/workspace-agent-config-store.ts";
import { LongAgentConfigStore } from "../../src/main/long-agent-config-store.ts";
import { LibraryAgentConfigStore } from "../../src/main/library-agent-config-store.ts";

export async function exportProfile(profile, destination, limit = Infinity) {
  let bytes = 0;
  const database = join(profile, "renderer-state", "conversations.sqlite");
  let exported = 0;
  async function save(value) {
    const text = JSON.stringify(
      { format: "maomao-writing.v1", ...value },
      (key, item) =>
        /^(?:apiKey|accessToken|refreshToken|authorization|password|cloudAuthHeaders|cookie|secret)$/i.test(
          key
        )
          ? undefined
          : item
    );
    bytes += Buffer.byteLength(text);
    if (bytes > limit) throw new Error("历史和设置超过单次下载限制");
    const id = createHash("sha256").update(text).digest("hex");
    await writeFile(join(destination, `${id}.writing.json`), text, {
      mode: 0o600,
      flag: "wx"
    });
    exported++;
  }
  async function history() {
    const db = new DatabaseSync(database, { readOnly: true });
    try {
      db.exec("BEGIN");
      const sql = new Statements(db),
        nodes = new JsonNodes(sql);
      const sessions = db.prepare(
        "SELECT s.* FROM sessions s JOIN scopes t ON s.scope_key=t.key WHERE t.removed=0 ORDER BY s.scope_key,s.updated_at"
      );
      const messages = db.prepare(
        "SELECT message_id,position,value_ref FROM messages WHERE scope_key=? AND session_id=? ORDER BY position"
      );
      for (const row of sessions.iterate()) {
        const metadata = row.metadata_ref
          ? nodes.read(JSON.parse(row.metadata_ref))
          : {};
        const records = messages
          .all(row.scope_key, row.session_id)
          .map((message) => ({
            messageId: message.message_id,
            position: message.position,
            value: nodes.read(JSON.parse(message.value_ref))
          }));
        await save({
          type: "history",
          key: row.scope_key,
          sessionId: row.session_id,
          deleted: Boolean(row.deleted),
          metadata,
          records
        });
      }
    } finally {
      db.close();
    }
  }
  const temp = await mkdtemp(join(tmpdir(), "writing-prefs-"));
  try {
    if (existsSync(database)) await history();
    await mkdir(join(temp, "config"));
    const preferences = [
      [
        "general-settings.json",
        "generalSettings",
        () =>
          new GeneralSettingsStore(temp).list().then((data) => data.settings)
      ],
      [
        "appearance.json",
        "appearance",
        () =>
          new AppearanceConfigStore(temp).list().then((data) => data.settings)
      ],
      [
        "workspace-agents.json",
        "short",
        () => new WorkspaceAgentConfigStore(temp).list("short")
      ],
      [
        "workspace-agents-script.json",
        "script",
        () => new WorkspaceAgentConfigStore(temp).list("script")
      ],
      [
        "long-workspace-agents.json",
        "long",
        () => new LongAgentConfigStore(temp).list()
      ],
      [
        "library-agents.json",
        "library",
        () => new LibraryAgentConfigStore(temp).list()
      ]
    ];
    for (const [name, type, load] of preferences) {
      const path = join(profile, "config", name);
      if (!existsSync(path)) continue;
      await copyFile(path, join(temp, "config", name));
      const source = await load();
      const group = {
        short: "workspaceAgents",
        script: "workspaceAgents",
        long: "longAgents",
        library: "libraryAgents"
      }[type];
      if (group) {
        const agents = source.agents.map(
          ({ id, domain, systemPrompt, welcomeShortcuts, readAccess }) =>
            type === "library"
              ? { domain, systemPrompt, readAccess }
              : { id, systemPrompt, welcomeShortcuts, readAccess }
        );
        await save({
          type: group,
          settings: {
            workspaceType: source.workspaceType,
            defaultPlotStageIds: source.defaultPlotStageIds,
            agents
          }
        });
      } else await save({ type, settings: source });
    }
    return exported;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
