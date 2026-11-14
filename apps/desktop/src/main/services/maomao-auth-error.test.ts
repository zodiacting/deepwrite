import { describe, expect, it } from "vitest";
import {
  MaomaoAuthHttpError,
  MaomaoAuthRejectedError,
  describeMaomaoAuthError,
  redactCloudAddress
} from "./maomao-auth-error";

const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/u;

describe("maomao auth error privacy", () => {
  it("redacts URLs and IPv4 literals from server text", () => {
    const text = redactCloudAddress(
      "请求 http://203.0.113.10:8080/api 经 10.0.0.1 失败"
    );
    expect(text).not.toMatch(IPV4);
    expect(text).not.toContain("203.0.113.10");
    expect(text).not.toContain("http://");
  });

  it("does not pass network details through to the Renderer", () => {
    const error = Object.assign(
      new Error("connect ECONNREFUSED 203.0.113.10:80"),
      { code: "ECONNREFUSED" }
    );
    const message = describeMaomaoAuthError(error);
    expect(message).toBe("毛毛云端服务拒绝了连接，请稍后重试。");
    expect(message).not.toMatch(IPV4);
  });

  it("redacts addresses from rejected login messages", () => {
    const message = describeMaomaoAuthError(
      new MaomaoAuthRejectedError("账号受限，请联系 http://203.0.113.10")
    );
    expect(message).toContain("账号受限");
    expect(message).not.toContain("203.0.113.10");
  });

  it("keeps unauthorized responses free of raw HTTP details", () => {
    expect(
      describeMaomaoAuthError(new MaomaoAuthHttpError("HTTP 401", 401))
    ).toBe("用户名或密码错误，或账号暂不可用。");
  });
});
