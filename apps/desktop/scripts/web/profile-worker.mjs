/* global self */
// Only opened on an explicit local folder choice. No user data leaves this worker over the network.
import initSqlJs from "sql.js";
import wasm from "sql.js/dist/sql-wasm-browser.wasm?url";
const MAX_SIZE = 256 * 1024 * 1024;
const preferenceFiles = new Map(
  Object.entries({
    "general-settings.json": "generalSettings",
    "appearance.json": "appearance",
    "workspace-agents.json": "workspaceAgents",
    "workspace-agents-script.json": "workspaceAgents",
    "long-workspace-agents.json": "longAgents",
    "library-agents.json": "libraryAgents"
  })
);
function archive(data, index) {
  const content = JSON.stringify(
    { format: "maomao-writing.v1", ...data },
    (key, value) =>
      /^(?:apiKey|accessToken|refreshToken|authorization|password|cloudAuthHeaders|cookie|secret|token|__proto__)$/i.test(
        key
      )
        ? undefined
        : value
  );
  return new File([content], `${index}.writing.json`, {
    type: "application/json"
  });
}
function rows(db, query, args = []) {
  const stmt = db.prepare(query);
  const output = [];
  try {
    stmt.bind(args);
    while (stmt.step()) output.push(stmt.getAsObject());
    return output;
  } finally {
    stmt.free();
  }
}
async function decodeChunk({ bytes, data, hash, encoding }) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 131072 || bytes % 2)
    throw new Error("chunk");
  const view = new Uint8Array(bytes);
  if (encoding === 1) {
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    let offset = 0;
    for await (const part of stream) {
      view.set(part, offset);
      offset += part.length;
    }
    if (offset !== bytes) throw new Error("chunk");
  } else if (encoding === 0 && data.length === bytes) view.set(data);
  else throw new Error("encoding");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", view));
  if (
    Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("") !== hash
  )
    throw new Error("digest");
  // Preserve individual UTF-16 code units including leading BOMs and split surrogate pairs.
  const text = new Uint16Array(view.buffer);
  let value = "";
  for (let i = 0; i < text.length; i += 8192)
    value += String.fromCharCode(...text.subarray(i, i + 8192));
  return value;
}
async function databaseFiles(file, output) {
  if (file.size > MAX_SIZE) throw new Error("size");
  const SQL = await initSqlJs({ locateFile: () => wasm });
  const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
  try {
    db.run("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON");
    if (rows(db, "SELECT version FROM schema_version")[0]?.version !== 1)
      throw new Error("schema");
    let budget = MAX_SIZE,
      remaining = 2000000;
    async function read(ref, depth = 0) {
      if (depth > 128 || --remaining < 0 || budget < 0)
        throw new Error("limit");
      if ("value" in ref) return ref.value;
      const [row] = rows(db, "SELECT value FROM nodes WHERE id=?", [ref.node]);
      const node = JSON.parse(row.value);
      if (node.kind === "text") {
        const chunks = rows(
          db,
          "SELECT c.hash,c.encoding,c.bytes,c.data FROM node_chunks n JOIN chunks c ON n.hash=c.hash WHERE n.node_id=? ORDER BY n.position",
          [ref.node]
        );
        let value = "";
        for (const chunk of chunks) {
          budget -= chunk.bytes;
          if (budget < 0) throw new Error("limit");
          value += await decodeChunk(chunk);
        }
        if (value.length !== node.size.textChars) throw new Error("text");
        return value;
      }
      const result = [];
      if (node.kind === "array") {
        for (const child of node.entries)
          result.push(await read(child, depth + 1));
        return result;
      }
      if (node.kind !== "object") throw new Error("node");
      for (const [key, child] of node.entries)
        result.push([key, await read(child, depth + 1)]);
      return Object.fromEntries(result);
    }
    for (const row of rows(
      db,
      "SELECT s.* FROM sessions s JOIN scopes t ON s.scope_key=t.key WHERE t.removed=0 ORDER BY s.scope_key,s.updated_at"
    )) {
      const metadata = row.metadata_ref
        ? await read(JSON.parse(row.metadata_ref))
        : {};
      const records = [];
      for (const m of rows(
        db,
        "SELECT message_id,position,value_ref FROM messages WHERE scope_key=? AND session_id=? ORDER BY position",
        [row.scope_key, row.session_id]
      ))
        records.push({
          messageId: m.message_id,
          position: m.position,
          value: await read(JSON.parse(m.value_ref))
        });
      if (records.length !== row.message_count) throw new Error("count");
      output.push(
        archive(
          {
            type: "history",
            key: row.scope_key,
            sessionId: row.session_id,
            metadata,
            deleted: Boolean(row.deleted),
            records
          },
          output.length
        )
      );
    }
  } finally {
    db.close();
  }
}
self.onmessage = async ({ data: files }) => {
  const output = [];
  let failed = false;
  for (const file of files) {
    try {
      if (file.name === "conversations.sqlite") {
        if (
          files.some(
            (f) =>
              f.webkitRelativePath === file.webkitRelativePath + "-wal" &&
              f.size > 0
          )
        )
          throw new Error("wal");
        await databaseFiles(file, output);
      } else if (
        preferenceFiles.has(file.name) &&
        file.size < 8 * 1024 * 1024
      ) {
        const settings = JSON.parse(await file.text());
        delete settings.version;
        output.push(
          archive(
            { type: preferenceFiles.get(file.name), settings },
            output.length
          )
        );
      }
    } catch {
      failed = true;
    }
  }
  self.postMessage({ files: output, failed });
};
