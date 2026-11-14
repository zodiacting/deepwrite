import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import {
  TransformationIdSchema,
  TransformationJobSchema,
  TransformationResultSchema,
  TransformationUnitRecordSchema,
  TransformationReceiptSchema,
  type TransformationJob,
  type TransformationResult,
  type TransformationUnitRecord,
  type TransformationReceipt
} from "@maomaoxiezuo/contracts";
import {
  commitProjectTransaction,
  recoverProjectTransaction
} from "../project-transaction";
import {
  ensureSecureDirectory,
  readNoFollowFile
} from "../long-project-store/io";

const MAX_BYTES = 64 * 1024 * 1024;
export class TransformationStore {
  readonly root: string;
  constructor(workspace: string) {
    this.root = join(workspace, "long-book-transformation-jobs");
  }
  directory(id: string) {
    return join(this.root, TransformationIdSchema.parse(id));
  }
  async read<T>(id: string, path: string): Promise<T> {
    const root = this.directory(id);
    await recoverProjectTransaction(root, MAX_BYTES);
    const { bytes } = await readNoFollowFile(
      join(root, path),
      MAX_BYTES,
      "改编任务记录",
      root
    );
    return JSON.parse(bytes.toString("utf8")) as T;
  }
  async load(id: string) {
    const job = TransformationJobSchema.parse(await this.read(id, "job.json"));
    if (job.id !== id) throw new Error("改编任务标识不一致。");
    return job;
  }
  async save(
    job: TransformationJob,
    files: Array<{ path: string; content: string }> = []
  ) {
    await ensureSecureDirectory(this.root, "改编任务根目录");
    await ensureSecureDirectory(this.directory(job.id), "改编任务目录");
    job.updatedAt = new Date().toISOString();
    await commitProjectTransaction({
      projectRoot: this.directory(job.id),
      maxFileBytes: MAX_BYTES,
      operations: [
        ...files,
        {
          path: "job.json",
          content: JSON.stringify(TransformationJobSchema.parse(job))
        }
      ]
    });
  }
  private key(unitId: string) {
    return createHash("sha256")
      .update(TransformationIdSchema.parse(unitId))
      .digest("hex");
  }
  recordPath(unitId: string) {
    return `records/${this.key(unitId)}.json`;
  }
  receiptPath(unitId: string) {
    return `receipts/${this.key(unitId)}.json`;
  }
  async record(
    jobId: string,
    unitId: string
  ): Promise<TransformationUnitRecord> {
    return TransformationUnitRecordSchema.parse(
      await this.read(jobId, this.recordPath(unitId))
    );
  }
  async result(jobId: string, unitId: string): Promise<TransformationResult> {
    return TransformationResultSchema.parse(
      (await this.record(jobId, unitId)).result
    );
  }
  async receipt(jobId: string, unitId: string): Promise<TransformationReceipt> {
    return TransformationReceiptSchema.parse(
      await this.read(jobId, this.receiptPath(unitId))
    );
  }
  async list() {
    try {
      const entries = await readdir(this.root, { withFileTypes: true });
      const result: TransformationJob[] = [];
      for (const entry of entries)
        if (
          entry.isDirectory() &&
          !entry.isSymbolicLink() &&
          TransformationIdSchema.safeParse(entry.name).success
        )
          result.push(await this.load(entry.name));
      return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }
  async remove(id: string) {
    await this.load(id);
    await rm(this.directory(id), { recursive: true });
  }
}
