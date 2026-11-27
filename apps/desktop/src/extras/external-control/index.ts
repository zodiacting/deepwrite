import {
  EXTERNAL_CONTROL_PROTOCOL_VERSION,
  ExternalControlOverviewSchema,
  findExternalControlTool,
  isExternalControlSettingsCommand,
  type ExternalControlClient,
  type ExternalControlOverview,
  type ExternalWindowRequest
} from "@maomaoxiezuo/contracts";
import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { auditTarget, createAuditLog } from "./audit-log";
import { bridgeClientConfigs, type BridgeConnection } from "./client-configs";
import { createClientApproval } from "./client-approval";
import {
  createExternalControlServer,
  type ExternalControlServer
} from "./control-server";
import type { ExternalControlPaths } from "./control-paths";
import {
  ensurePrivateDirectory,
  removeExternalControlState,
  writeExternalControlState
} from "./control-state-file";
import { ExternalControlError } from "./errors";
import {
  callExternalControlTool,
  type ExternalControlAppState
} from "./tool-routes";
import { createWindowRequests } from "./window-requests";

export { EXTERNAL_CONTROL_LAUNCH_FLAG } from "@maomaoxiezuo/contracts";
export { resolveExternalControlPaths } from "./control-paths";

interface ExternalControlOptions {
  paths: ExternalControlPaths;
  app: Omit<ExternalControlAppState, "windowRequest">;
  sendWindowRequest(id: string, request: ExternalWindowRequest): void;
  confirmClient(client: ExternalControlClient): Promise<boolean>;
  connection(): BridgeConnection;
  pid?: number;
  createToken?: () => string;
  now?: () => string;
  warn?: (message: string) => void;
}

/** Owns one private, local endpoint; never listens on a TCP port. */
export function createExternalControl(options: ExternalControlOptions) {
  const now = options.now ?? (() => new Date().toISOString());
  const warn = options.warn ?? console.warn;
  const inData = (...path: string[]) =>
    join(options.app.dataDirectory(), ...path);
  const approval = createClientApproval({
    accessFile: () => inData("config", "external-control.json"),
    confirm: options.confirmClient
  });
  const windowRequests = createWindowRequests({
    send: options.sendWindowRequest
  });
  const state = { ...options.app, windowRequest: windowRequests.request };
  const audit = createAuditLog(
    () => inData("logs", "external-control.jsonl"),
    warn
  );
  const identity = {
    protocolVersion: EXTERNAL_CONTROL_PROTOCOL_VERSION,
    appVersion: options.app.appVersion,
    pid: options.pid ?? process.pid
  };
  const runOwners = new Map<string, string>();
  let enabled = false;
  let settingsKnown = false;
  let launchRequested = false;
  let stopped = false;
  let updating = false;
  let accessEpoch = 0;
  let server: ExternalControlServer | undefined;
  let queue: Promise<void> = Promise.resolve();

  async function handleCall(
    tool: string,
    args: Record<string, unknown>,
    client: ExternalControlClient
  ): Promise<unknown> {
    const epoch = accessEpoch;
    const assertAllowed = () => {
      if (!enabled || stopped || epoch !== accessEpoch)
        throw new ExternalControlError(
          "external.disabled",
          "外部连接已关闭或授权已更改，请重新连接。"
        );
    };
    if (!enabled || stopped)
      throw new ExternalControlError(
        "external.disabled",
        "请在毛毛写作设置中启用外部智能体。"
      );
    const audited = !findExternalControlTool(tool)?.annotations.readOnlyHint;
    const record = (result: string) =>
      audited
        ? audit.append({
            time: now(),
            client: client.name,
            tool: tool.slice(0, 120),
            target: auditTarget(args),
            result
          })
        : Promise.resolve();
    try {
      if (
        ["get_agent_run", "answer_agent_question", "stop_agent_run"].includes(
          tool
        ) &&
        runOwners.get(String(args.runId)) !== client.name
      ) {
        throw new ExternalControlError(
          "external.not_found",
          "找不到这个客户端发起的运行。"
        );
      }
      const value = await callExternalControlTool(
        state,
        tool,
        args,
        assertAllowed
      );
      if (
        tool === "run_agent" &&
        value &&
        typeof value === "object" &&
        "runId" in value &&
        typeof value.runId === "string"
      )
        runOwners.set(value.runId, client.name);
      await record("ok");
      return value;
    } catch (error: unknown) {
      await record(
        error instanceof ExternalControlError ? error.code : "failed"
      );
      throw error;
    }
  }

  async function overview(): Promise<ExternalControlOverview> {
    const [clients, activity] = await Promise.all([
      approval.list(),
      audit.recent(50)
    ]);
    return ExternalControlOverviewSchema.parse({
      enabled: Boolean(server) && enabled,
      clients,
      activity: activity.map(({ time, client, tool, result }) => ({
        time,
        client,
        tool,
        result
      })),
      configs: bridgeClientConfigs(options.connection())
    });
  }

  async function stopServer(): Promise<void> {
    const running = server;
    server = undefined;
    await running?.stop();
  }

  async function reconcile(): Promise<void> {
    if (!settingsKnown && !stopped) return;
    if (enabled && !stopped) {
      if (server) return;
      const token = options.createToken?.() ?? randomBytes(32).toString("hex");
      const created = createExternalControlServer({
        endpoint: options.paths.endpoint,
        token,
        authorize: approval.authorize,
        handleCall
      });
      await ensurePrivateDirectory(options.paths.directory);
      await created.start();
      server = created;
      await audit.trim();
      await writeExternalControlState(options.paths.stateFile, {
        ...identity,
        status: "ready",
        endpoint: options.paths.endpoint,
        token,
        startedAt: now()
      });
    } else {
      await stopServer();
      if (launchRequested && !stopped)
        await writeExternalControlState(options.paths.stateFile, {
          ...identity,
          status: "disabled"
        });
      else if (updating)
        await writeExternalControlState(options.paths.stateFile, {
          ...identity,
          status: "updating",
          startedAt: now()
        });
      else await removeExternalControlState(options.paths.stateFile);
    }
  }

  function enqueue(): Promise<void> {
    queue = queue.then(reconcile).catch(async () => {
      warn("毛毛写作无法启动本地外部智能体连接。");
      await stopServer().catch(() => undefined);
      await removeExternalControlState(options.paths.stateFile).catch(
        () => undefined
      );
    });
    return queue;
  }

  return {
    sync(nextEnabled: boolean): Promise<void> {
      if (!nextEnabled) accessEpoch += 1;
      if (!nextEnabled) approval.reset();
      enabled = nextEnabled;
      settingsKnown = true;
      return enqueue();
    },
    noteLaunchRequest(): Promise<void> {
      launchRequested = true;
      return enqueue();
    },
    resolveWindowResponse: windowRequests.resolve,
    async handleSettingsCommand(
      command: CommandEnvelope
    ): Promise<CommandResult | undefined> {
      if (!isExternalControlSettingsCommand(command.type)) return undefined;
      try {
        if (command.type === "externalControl.revokeClient") {
          accessEpoch += 1;
          await approval.revoke(command.payload.name);
          server?.disconnectClient(command.payload.name);
        }
        return {
          status: "accepted",
          requestId: command.id,
          payload: await overview()
        };
      } catch {
        return {
          status: "rejected",
          requestId: command.id,
          error: {
            code: "external.not_ready",
            message: "无法读取外部智能体设置，请稍后重试。"
          }
        };
      }
    },
    stop(input: { updating?: boolean } = {}): Promise<void> {
      accessEpoch += 1;
      stopped = true;
      updating = input.updating === true;
      return enqueue();
    }
  };
}

export type ExternalControl = ReturnType<typeof createExternalControl>;
