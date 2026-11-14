import {
  classifyNetworkFailure,
  type NetworkFailureKind
} from "../network-failure";

const NETWORK_MESSAGES: Record<NetworkFailureKind, string> = {
  timeout: "连接毛毛云端服务超时，请检查网络或代理设置后重试。",
  dns: "无法解析毛毛云端服务地址，请检查 DNS 或网络连接。",
  certificate:
    "毛毛云端服务安全证书校验失败，请检查系统时间、网络代理或证书设置。",
  proxy: "无法通过网络代理连接毛毛云端服务，请检查系统代理设置。",
  refused: "毛毛云端服务拒绝了连接，请稍后重试。",
  interrupted: "与毛毛云端服务的连接意外中断，请检查网络后重试。",
  unknown: "毛毛云端服务暂时不可用，请稍后重试。"
};

const ADDRESS_PATTERNS: readonly RegExp[] = [
  /\bhttps?:\/\/[^\s"'<>]+/giu,
  /\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b/giu,
  /\b(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4})?\b/giu,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/gu,
  /\b(?:[a-z0-9-]+\.)+[a-z]{2,}:\d{2,5}\b/giu
];
const HIDDEN_ADDRESS = "云端地址";
const MAX_DETAIL_LENGTH = 200;

export class MaomaoAuthHttpError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "MaomaoAuthHttpError";
  }
}

/** A server message that is safe to show once the cloud address is redacted. */
export class MaomaoAuthRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaomaoAuthRejectedError";
  }
}

export class MaomaoAuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaomaoAuthConfigError";
  }
}

/** Remove cloud URLs and IP literals from text that may reach the Renderer. */
export function redactCloudAddress(value: string): string {
  let text = String(value || "");
  for (const pattern of ADDRESS_PATTERNS) {
    text = text.replace(pattern, HIDDEN_ADDRESS);
  }
  return text.replace(/\s+/gu, " ").trim().slice(0, MAX_DETAIL_LENGTH);
}

export function describeMaomaoAuthError(error: unknown): string {
  if (error instanceof MaomaoAuthConfigError) return error.message;
  if (error instanceof MaomaoAuthRejectedError) {
    return (
      redactCloudAddress(error.message) ||
      "登录失败，请检查用户名和密码后重试。"
    );
  }
  if (error instanceof MaomaoAuthHttpError) {
    const detail = redactCloudAddress(error.message);
    const hasDetail = Boolean(detail) && !/^HTTP\s+\d+$/iu.test(detail);
    if (error.status === 401 || error.status === 403) {
      return hasDetail ? detail : "用户名或密码错误，或账号暂不可用。";
    }
    if (error.status >= 400 && error.status < 500 && hasDetail) {
      return detail;
    }
    return `毛毛云端服务暂时不可用（HTTP ${error.status}），请稍后重试。`;
  }
  return NETWORK_MESSAGES[classifyNetworkFailure(error).kind];
}
