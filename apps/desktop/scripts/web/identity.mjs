import { randomUUID } from "node:crypto";
import { workerData } from "node:worker_threads";
const sessionId = randomUUID();
let grant;
export function updateGrant(value) {
  grant = value;
}
export const maomaoAuthService = {
  async getBootstrapCredential(options = {}) {
    if (
      !grant ||
      grant.expiresAt <= Date.now() ||
      (options.sessionId && options.sessionId !== sessionId) ||
      options.rejectedAccessToken === grant.token
    )
      return null;
    return {
      accessToken: grant.token,
      baseUrl: workerData.origin,
      headers: {},
      userId: workerData.owner,
      sessionId
    };
  }
};
