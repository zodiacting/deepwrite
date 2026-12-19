<script setup lang="ts">
import { importProfileFile } from "../utils/webProfileImport";
import { inject, ref, onMounted } from "vue";
import { locale } from "../i18n";
interface ProjectFile {
  name: string;
  file: File;
}
interface Project {
  omitted?: number;
  priority?: number;
  profile?: File;
  id: string;
  title: string;
  files: ProjectFile[];
  size: number;
  selected: boolean;
  state: string;
}
interface DetachedProject {
  key: string;
  title: string;
}
interface MigrationApi {
  exportWorkspace(): Promise<{ status: string }>;
  detachedProjects(): Promise<DetachedProject[]>;
  restoreProject(key: string): Promise<{ status: string }>;
  projectFile(name: string): boolean;
  projectLimits: { bytes: number; files: number };
  previewProfile(files: File[]): Promise<{ files: File[]; failed: boolean }>;
  importProject(
    files: ProjectFile[]
  ): Promise<{ id: string; status: "skipped" | "imported" }>;
}
const bridge = inject<
  import("@maomaoxiezuo/contracts").MaomaoxiezuoApi & {
    migration: MigrationApi;
  }
>("writingPlatform")!;
const projects = ref<Project[]>([]);
const detached = ref<DetachedProject[]>([]);
const archiveMessage = ref("");
onMounted(async () => {
  try {
    detached.value = await bridge.migration.detachedProjects();
  } catch {
    archiveMessage.value = text(
      "无法获取已移出的作品，请刷新重试。",
      "Could not load removed projects. Reload and try again."
    );
  }
});
async function archive(key?: string) {
  busy.value = true;
  archiveMessage.value = "";
  try {
    if (key) {
      await bridge.migration.restoreProject(key);
      detached.value = detached.value.filter((item) => item.key !== key);
      archiveMessage.value = text(
        "已恢复，请刷新查看。",
        "Restored. Reload to view."
      );
    } else {
      await bridge.migration.exportWorkspace();
      archiveMessage.value = text(
        "已发起下载。请妥善保管包含原稿与会话的文件。",
        "Download started. Keep this private archive safe."
      );
    }
  } catch (error) {
    archiveMessage.value =
      error instanceof Error
        ? error.message
        : text("请暂停任务再试。", "Pause active tasks and try again.");
  } finally {
    busy.value = false;
  }
}
const busy = ref(false);
const message = ref("");
const text = (zh: string, en: string) => (locale.value === "en-US" ? en : zh);
async function inspect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (!files.length) return;
  projects.value = [];
  busy.value = true;
  message.value = "";
  try {
    const preview = await bridge.migration.previewProfile(files);
    if (preview.failed)
      message.value = text(
        "部分历史或设置未能读取。请彻底退出桌面版再选一次，或使用离线导出工具。",
        "Some files could not be read. Quit the desktop app and try again or use the offline converter."
      );
    for (const file of [
      ...preview.files,
      ...files.filter((item) => item.name.endsWith(".writing.json"))
    ]) {
      if (file.size > 64 * 1024 * 1024) continue;
      const entry = await file
        .text()
        .then(JSON.parse)
        .catch(() => null);
      if (entry?.format !== "maomao-writing.v1") continue;
      const history = entry.type === "history";
      const names: Record<string, string> = {
        generalSettings: text("常规设置", "General"),
        appearance: text("外观", "Appearance"),
        workspaceAgents: text("短篇或剧本智能体", "Writing agents"),
        libraryAgents: text("资料库智能体", "Library agents"),
        longAgents: text("长篇智能体", "Novel agents")
      };
      if (!history && !Object.hasOwn(names, entry.type)) continue;
      const title = history
        ? `${text("历史对话", "History")} · ${entry.metadata?.title || entry.sessionId}`
        : `${names[entry.type]} · ${text("将替换同类设置", "Replaces these settings")}`;
      projects.value.push({
        id: file.name,
        title,
        files: [{ file, name: file.name }],
        size: file.size,
        selected: history,
        state: "",
        profile: file
      });
    }
    const groups = new Map<string, File[]>();
    for (const file of files) {
      const path = file.webkitRelativePath;
      if (path.endsWith("/deepwrite.json"))
        groups.set(path.slice(0, -"deepwrite.json".length), []);
    }
    for (const file of files) {
      const path = file.webkitRelativePath;
      let boundary = path.lastIndexOf("/");
      while (boundary > 0) {
        const items = groups.get(path.slice(0, boundary + 1));
        if (items) {
          items.push(file);
          break;
        }
        boundary = path.lastIndexOf("/", boundary - 1);
      }
    }
    for (const [base, items] of groups) {
      const manifest = items.find(
        (file) => file.webkitRelativePath === base + "deepwrite.json"
      );
      if (!manifest || manifest.size > 8 * 1024 * 1024) continue;
      const data = await manifest
        .text()
        .then(JSON.parse)
        .catch(() => null);
      if (
        !data?.id ||
        !/^deepwrite\.(?:book|long-book|(?:material|skill)-(?:group|library))$/.test(
          data.kind
        )
      )
        continue;
      const project = items
        .map((file) => ({
          file,
          name: file.webkitRelativePath.slice(base.length)
        }))
        .filter(({ name }) => bridge.migration.projectFile(name));
      const priority = data.kind.endsWith("-library")
        ? 0
        : data.kind.endsWith("-group")
          ? 1
          : 2;
      const size = project.reduce((total, item) => total + item.file.size, 0);
      const tooLarge =
        size > bridge.migration.projectLimits.bytes ||
        project.length > bridge.migration.projectLimits.files ||
        project.some(({ file }) => file.size > 23 * 1024 * 1024);
      projects.value.push({
        priority,
        omitted: items.length - project.length,
        id: data.id,
        title: data.title || data.name || data.id,
        files: project,
        size,
        selected: !tooLarge,
        state: tooLarge ? text("超过本次导入限制", "Too large") : ""
      });
    }
    projects.value.sort((a, b) => (a.priority ?? 3) - (b.priority ?? 3));
    if (!message.value && !projects.value.length)
      message.value = text(
        "未识别到作品。请选择包含 deepwrite.json 的文件夹。",
        "Choose a folder containing deepwrite.json."
      );
  } finally {
    busy.value = false;
  }
}
async function upload() {
  busy.value = true;
  try {
    for (const project of projects.value) {
      if (!project.selected || project.state) continue;
      try {
        const status = project.profile
          ? await importProfileFile(bridge, project.profile)
          : (await bridge.migration.importProject(project.files)).status;
        project.state =
          status === "imported"
            ? text("已导入", "Imported")
            : text("已有同 ID，已跳过", "Already exists, skipped");
        project.selected = false;
      } catch {
        project.state = text(
          "未导入，请核对文件后重试",
          "Failed, check files and retry"
        );
      }
    }
    message.value = text(
      "请核对下方结果，刷新后查看作品。",
      "Check the results below, then reload to view the imported projects."
    );
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <section class="web-import">
    <h2>{{ text("从桌面版导入作品", "Import desktop projects") }}</h2>
    <p>
      {{
        text(
          "选择工作目录或单本作品文件夹。先在浏览器检查，确认后才上传所选项目内的文件。请移出与创作无关的私人文件，关联素材库请一同勾选。",
          "Select a workspace or a project folder. Review it locally before uploading. Remove unrelated private files and include linked libraries."
        )
      }}
    </p>
    <p>
      {{
        text(
          "保留作品编号和关联关系。遇到同编号会跳过，原件不变。每个项目最多 256 MB、2 万个文件，单文件不超过 23 MB。导入历史和设置时，请先退出桌面版，再选择含 renderer-state 和 config 的用户数据目录。原数据库、账号和密钥文件不会上传。设置默认不勾选。",
          "Existing IDs are skipped. Originals stay intact. Up to 256 MB and 20,000 files per project, 23 MB per file. Quit the desktop app and select its data folder containing renderer-state and config. The original database and login files stay on this device. Settings are opt-in."
        )
      }}
    </p>
    <input
      type="file"
      webkitdirectory
      multiple
      :disabled="busy"
      @change="inspect"
    />
    <label v-for="(item, index) in projects" :key="index"
      ><input
        v-model="item.selected"
        type="checkbox"
        :disabled="busy || !!item.state"
      />{{ item.title }} · {{ item.files.length }}
      {{ text("个文件", "files") }} · {{ (item.size / 1048576).toFixed(2) }} MB
      <span v-if="item.omitted">{{
        text(
          `跳过 ${item.omitted} 个无关文件`,
          `Skipping ${item.omitted} unrelated files`
        )
      }}</span
      ><strong>{{ item.state }}</strong></label
    >
    <button
      v-if="projects.length"
      type="button"
      :disabled="busy || !projects.some((item) => item.selected && !item.state)"
      @click="upload"
    >
      {{
        busy
          ? text("处理中…", "Working…")
          : text("确认导入所选项目", "Import selected projects")
      }}
    </button>
    <p role="status">{{ message }}</p>
    <h2 v-if="detached.length">
      {{ text("从列表移出的项目", "Removed from your list") }}
    </h2>
    <button
      v-for="item in detached"
      :key="item.key"
      :disabled="busy"
      type="button"
      @click="archive(item.key)"
    >
      {{ text("重新打开", "Reopen") }} · {{ item.title }}
    </button>
    <h2>{{ text("下载个人创作备份", "Download a personal archive") }}</h2>
    <p>
      {{
        text(
          "先保存并暂停生成。备份包含工作区作品、素材、历史和可迁移设置，含从列表移出的项目。解压后可在上方选择目录导入。单次最多 40 MB。",
          "Save and pause generation first. Includes projects, libraries, history, transferable preferences and removed projects. Unzip, then select the folder above to import. Up to 40 MB."
        )
      }}
    </p>
    <button type="button" :disabled="busy" @click="archive()">
      {{ text("下载备份 ZIP", "Download ZIP") }}
    </button>
    <p role="status">{{ archiveMessage }}</p>
  </section>
</template>
<style scoped>
.web-import {
  display: grid;
  gap: 16px;
  font-size: 14px;
  line-height: 1.65;
}
.web-import h2 {
  font-size: 17px;
}
.web-import p {
  margin: 0;
  opacity: 0.8;
}
.web-import label {
  display: flex;
  gap: 10px;
  align-items: center;
  overflow-wrap: anywhere;
}
.web-import button {
  justify-self: start;
  padding: 9px 16px;
  border-radius: 9px;
  background: var(--accent, #286fd6);
  color: white;
}
.web-import button:disabled {
  opacity: 0.5;
}
</style>
