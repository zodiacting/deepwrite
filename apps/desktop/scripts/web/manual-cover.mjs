import { randomUUID } from "node:crypto";
import { BookIdentityBookInputSchema } from "../../../../packages/contracts/src/book-identity/commands.ts";
import { BookIdentityCoverRoundSchema } from "../../../../packages/contracts/src/book-identity/record.ts";
import {
  BOOK_IDENTITY_MAX_ROUNDS_PER_FIELD,
  BOOK_IDENTITY_MAX_IMAGES
} from "../../../../packages/contracts/src/book-identity/limits.ts";
import { nativeImage } from "./platform.mjs";

// Preserve the same per-project queue and atomic asset rollback as editing or adopting a cover.
export function manualCover(store, emit) {
  return async (raw, pngBase64, thumbBase64) => {
    const { book } = BookIdentityBookInputSchema.parse(raw);
    if (typeof pngBase64 !== "string" || typeof thumbBase64 !== "string")
      throw new Error("请选择封面文件");
    const png = Buffer.from(pngBase64, "base64"),
      thumb = Buffer.from(thumbBase64, "base64");
    if (
      png.length > 20 * 1024 * 1024 ||
      thumb.length > 2 * 1024 * 1024 ||
      png[0] !== 137 ||
      thumb[0] !== 255
    )
      throw new Error("封面格式或大小不符");
    const { width, height } = nativeImage.createFromBuffer(png).getSize();
    const preview = nativeImage.createFromBuffer(thumb).getSize();
    if (
      Math.max(width, height) > 4096 ||
      Math.max(preview.width, preview.height) > 512
    )
      throw new Error("封面尺寸过大");
    const id = `img_${randomUUID()}`;
    const file = `covers/${id}.png`,
      thumbnail = `covers/${id}.thumb.jpg`;
    const createdAt = store.now();
    const image = {
      id,
      file,
      thumb: thumbnail,
      width,
      height,
      createdAt,
      imageProfile: { id: "manual-upload", presetId: "manual", model: "manual" }
    };
    const ratios = ["3:4", "2:3", "9:16", "1:1", "16:9"];
    const distance = (value) => {
      const [w, h] = value.split(":").map(Number);
      return Math.abs(w / h - width / height);
    };
    const round = BookIdentityCoverRoundSchema.parse({
      id: `round_${randomUUID()}`,
      source: "manual",
      field: "cover",
      createdAt,
      request: {
        candidateCount: 1,
        seedCandidateIds: [],
        imagesPerCandidate: 1,
        aspectRatio: ratios.sort((a, b) => distance(a) - distance(b))[0],
        titleRendering: "overlay",
        autoRender: false
      },
      candidates: [
        {
          id: `cand_${randomUUID()}`,
          concept: "上传的封面",
          scene: "原图",
          composition: `${width} × ${height}`,
          palette: ["#ffffff"],
          artStyle: "手动上传",
          typography: "",
          titlePlacement: "top",
          prompt: "保留原图",
          rationale: "",
          images: [image]
        }
      ]
    });
    const result = await store.mutate(book, async (record, context) => {
      const covers = record.rounds.filter((r) => r.field === "cover");
      if (
        covers.length >= BOOK_IDENTITY_MAX_ROUNDS_PER_FIELD ||
        covers.flatMap((r) => r.candidates.flatMap((c) => c.images)).length >=
          BOOK_IDENTITY_MAX_IMAGES
      )
        throw new Error("封面记录已满，请先清理旧记录");
      await context.assets.put(file, png, true);
      await context.assets.put(thumbnail, thumb, true);
      record.rounds.push(round);
    });
    emit(book, result.revision);
    return result;
  };
}
