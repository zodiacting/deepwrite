import { describe, expect, it } from "vitest";
import source from "./MaomaoLogin.vue?raw";

const ipv4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/u;

describe("MaomaoLogin privacy", () => {
  it("does not display a cloud endpoint or server address", () => {
    expect(source).not.toContain("连接到");
    expect(source).not.toMatch(/https?:\/\//iu);
    expect(source).not.toMatch(ipv4);
  });

  it("does not render raw errors returned by the IPC layer", () => {
    expect(source).not.toContain("error.message");
  });

  it("reloads the new application after a successful login", () => {
    expect(source).toContain(
      "response?.success && response.data?.authenticated"
    );
    expect(source).toContain("window.location.reload()");
  });
});
