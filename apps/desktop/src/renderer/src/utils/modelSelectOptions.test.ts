import { describe, expect, it } from "vitest";
import { buildModelSelectOptions } from "./modelSelectOptions";

describe("shared text model selections", () => {
  it("keeps only the authorized Maomao writing catalog in every selector", () => {
    const options = buildModelSelectOptions([
      { id: "legacy", label: "Legacy", provider: "custom" },
      {
        id: "cloud-b",
        label: "Writer B",
        provider: "openai",
        managedBy: "maomao-writing"
      },
      {
        id: "official",
        label: "Official",
        provider: "deepwrite",
        managedBy: "deepwrite-official"
      },
      {
        id: "cloud-a",
        label: "Writer A",
        provider: "anthropic",
        managedBy: "maomao-writing"
      }
    ]);
    expect(options.map(({ value, label }) => ({ value, label }))).toEqual([
      { value: "cloud-b", label: "Writer B" },
      { value: "cloud-a", label: "Writer A" }
    ]);
    expect(options.map(({ group }) => group.key)).toEqual(["cloud", "cloud"]);
  });
});
