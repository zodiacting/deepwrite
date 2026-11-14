import { runCloudAgentTeamSmoke } from "./cloud-agent-teams-smoke";
import { runCloudAuthSmoke } from "./cloud-auth-smoke";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { app, BrowserWindow } from "electron";
import {
  MaomaoCloudSkillService,
  maomaoCloudSkillService
} from "../../src/main/services/maomaoCloudSkillService";
import { maomaoAuthService } from "../../src/main/services/maomaoAuthService";
import { initMaomaoCloudSkillsBridge } from "../../src/main/bridge/maomaoCloudSkillsBridge";
import { cloudSkillDigest } from "../../src/main/services/maomaoCloudSkillArchive";
import { createZip } from "../../src/main/zip-writer";
import { prepareMaomaoCloudSkillContext } from "../../src/main/maomao-cloud-skill-context";
import { createDesktopStartup } from "../../src/main/desktop-startup";
import { registerMarketplaceIpc } from "../../src/main/ipc/marketplace-ipc";

// Only isolated test data and an invalid token are used. No existing login is read.
const profile = process.env.MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_PROFILE;
const preload = process.env.MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_PRELOAD;
if (!profile || !preload)
  throw new Error("Cloud skills smoke requires a disposable profile");
app.setPath("userData", profile);
createDesktopStartup();
const bytes = createZip([
  {
    name: "SKILL.md",
    data: Buffer.from("---\nname: test-skill\n---\n检查场景目标。")
  },
  { name: "references/checklist.md", data: Buffer.from("检查章末钩子。") },
  {
    name: "references/large.md",
    data: Buffer.from(
      Array.from(
        { length: 6000 },
        (_, index) =>
          `规则${index}: ${createHash("sha256").update(`fixture-${index}`).digest("hex")}\n`
      ).join("") + "LARGE_REFERENCE_END"
    )
  }
]);
const item = {
  skillId: "smoke-skill",
  slug: "smoke-skill",
  name: "烟测方法",
  summary: "场景与钩子检查",
  tags: [],
  status: "published",
  enabledClients: ["maomaoxiezuo"],
  defaultChannel: "stable",
  latestByChannel: { stable: "1.0.0" }
};
let denied = false;
let downloads = 0;
let requests = 0;
const server = createServer(async (request, response) => {
  requests += 1;
  assert.equal(
    request.headers.authorization,
    "Bearer invalid-cloud-smoke-token"
  );
  if (denied) {
    response.writeHead(403).end();
    return;
  }
  const url = new URL(request.url!, "http://example.test");
  response.setHeader("Content-Type", "application/json");
  if (url.pathname.endsWith("/catalog")) {
    assert.equal(url.searchParams.get("client"), "maomaoxiezuo");
    response.end(
      JSON.stringify({
        items: [
          item,
          { ...item, skillId: "disabled-skill", status: "disabled" }
        ]
      })
    );
  } else if (url.pathname.endsWith("/resolve")) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), {
      skillId: "smoke-skill",
      channel: "stable",
      client: "maomaoxiezuo",
      agentType: "",
      appVersion: "1.6.3"
    });
    response.end(
      JSON.stringify({
        skillId: item.skillId,
        channel: "stable",
        resolvedVersion: "1.0.0",
        artifactUrl: "/api/desktop/skills/artifacts/smoke-skill/1.0.0",
        checksum: cloudSkillDigest(bytes),
        manifest: { entry: "SKILL.md", assets: [], remoteDependencies: [] },
        catalog: item
      })
    );
  } else {
    assert.equal(
      url.pathname,
      "/api/desktop/skills/artifacts/smoke-skill/1.0.0"
    );
    assert.equal(url.searchParams.get("client"), "maomaoxiezuo");
    downloads += 1;
    response.setHeader("Content-Type", "application/zip");
    response.end(bytes);
  }
});

async function main() {
  let window: BrowserWindow | undefined;
  try {
    await app.whenReady();
    if (process.env.MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_CLOSED_STDERR === "1") {
      process.stderr.write("Isolated fixture: closed launcher output.\n");
    }
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const getCredential = async () => ({
      sessionId: "00000000-0000-4000-8000-000000000001",
      baseUrl: `http://127.0.0.1:${address.port}`,
      accessToken: "invalid-cloud-smoke-token"
    });
    maomaoAuthService.getBootstrapCredential = getCredential;
    const service = new MaomaoCloudSkillService({
      userData: profile,
      appVersion: () => "1.6.3"
    });
    maomaoCloudSkillService.readRuntimeSkills = (ids) =>
      service.readRuntimeSkills(ids);
    maomaoCloudSkillService.syncCatalog = () => service.syncCatalog();
    maomaoCloudSkillService.listCatalog = () => service.listCatalog();
    await service.init();
    initMaomaoCloudSkillsBridge();
    window = new BrowserWindow({
      show: false,
      webPreferences: { contextIsolation: true, sandbox: true, preload }
    });
    registerMarketplaceIpc({ getMainWindow: () => window });
    await window.loadURL("data:text/html,<html></html>");
    assert.match(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.marketplace.session().then(()=>'unexpected success',error=>error.message)"
      ),
      /上游技能广场已停用/
    );
    assert.equal(requests, 0);
    maomaoAuthService.getBootstrapCredential = async () => null;
    assert.match(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.maomaoCloudSkills.syncCatalog().then(()=>'unexpected success',error=>error.message)"
      ),
      /重新登录/
    );
    assert.equal(requests, 0);
    maomaoAuthService.getBootstrapCredential = getCredential;
    assert.equal(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.maomaoCloudSkills.syncCatalog().then(catalog=>catalog.items.length)"
      ),
      1
    );
    requests = 0;
    assert.deepEqual(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.maomaoCloudSkills.loadRuntimeSkills({skillIds:[]})"
      ),
      { skills: [], notices: [] }
    );
    for (const input of ["", "{skillIds:['../escape']}"]) {
      assert.equal(
        await window.webContents.executeJavaScript(
          `window.maomaoxiezuo.maomaoCloudSkills.loadRuntimeSkills(${input}).then(()=>false,()=>true)`
        ),
        true
      );
    }
    assert.equal(requests, 0);
    const prepared = await window.webContents.executeJavaScript(
      "window.maomaoxiezuo.maomaoCloudSkills.loadRuntimeSkills({skillIds:['smoke-skill']})"
    );
    assert.ok(prepared.skills.length >= 3);
    assert.deepEqual(prepared.notices, []);
    assert.equal(prepared.skills[0].id, "cloud:smoke-skill");
    assert.ok(prepared.skills.every((skill: object) => !("content" in skill)));
    assert.deepEqual(
      await window.webContents.executeJavaScript(
        "Object.keys(window.maomaoxiezuo.maomaoCloudSkills).sort()"
      ),
      ["listCatalog", "loadRuntimeSkills", "syncCatalog"]
    );
    const internal = await prepareMaomaoCloudSkillContext(
      {
        attachedSkills: prepared.skills.map((skill: object) => ({
          ...skill,
          content: ""
        }))
      },
      () => service.readRuntimeSkills(["smoke-skill"])
    );
    assert.ok(
      internal?.attachedSkills?.[0]?.content.includes("检查场景目标。")
    );
    assert.ok(
      internal?.attachedSkills?.some((skill) =>
        skill.content.includes("检查章末钩子。")
      )
    );
    assert.ok(
      internal?.attachedSkills?.some((skill) =>
        skill.content.includes("LARGE_REFERENCE_END")
      )
    );
    assert.deepEqual(
      (await readdir(profile)).filter((name) => name === "maomao-cloud-skills"),
      []
    );
    assert.equal(downloads, 1);
    const before = requests;
    await assert.rejects(service.ensureInstalled("../escape"));
    assert.equal(requests, before);
    denied = true;
    assert.equal(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.maomaoCloudSkills.loadRuntimeSkills({skillIds:['smoke-skill']}).then(()=>false,()=>true)"
      ),
      true
    );
    assert.equal(downloads, 1);
    maomaoCloudSkillService.readRuntimeSkills = async () => ({
      skills: [],
      notices: ["x".repeat(501)]
    });
    assert.equal(
      await window.webContents.executeJavaScript(
        "window.maomaoxiezuo.maomaoCloudSkills.loadRuntimeSkills({skillIds:['smoke-skill']}).then(()=>false,()=>true)"
      ),
      true
    );
    await runCloudAgentTeamSmoke(window, profile!);
    await runCloudAuthSmoke(profile!);
    console.log("MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_OK");
  } catch (error) {
    console.log(error);
    process.exitCode = 1;
  } finally {
    window?.destroy();
    server.close();
    app.exit(process.exitCode ?? 0);
  }
}
void main();
