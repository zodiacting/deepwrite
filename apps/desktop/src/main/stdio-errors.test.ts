import { Writable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { guardStandardStreamErrors } from "./stdio-errors";

function stream() {
  return new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    }
  });
}

describe("desktop standard output lifetime", () => {
  it("handles an asynchronous write error from a disconnected launcher", async () => {
    const closed = new Writable({
      write(_chunk, _encoding, callback) {
        callback(
          Object.assign(new Error("disconnected pipe"), { code: "EPIPE" })
        );
      }
    });
    const report = vi.fn();
    const dispose = guardStandardStreamErrors(
      { stdout: stream(), stderr: closed },
      report
    );
    closed.write("IPC error log");
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(report).toHaveBeenCalledExactlyOnceWith("stderr");
    dispose();
  });

  it("records each disconnected stream once and can remove its listeners", () => {
    const streams = { stdout: stream(), stderr: stream() };
    const report = vi.fn();
    const dispose = guardStandardStreamErrors(streams, report);
    for (const output of Object.values(streams)) {
      output.emit("error", { code: "EPIPE" });
      output.emit("error", { code: "EPIPE" });
    }
    expect(report.mock.calls).toEqual([["stdout"], ["stderr"]]);
    dispose();
    expect(streams.stdout.listenerCount("error")).toBe(0);
    expect(streams.stderr.listenerCount("error")).toBe(0);
  });

  it("preserves unrelated output failures", () => {
    const streams = { stdout: stream(), stderr: stream() };
    const report = vi.fn();
    const dispose = guardStandardStreamErrors(streams, report);
    const error = Object.assign(new Error("disk failure"), { code: "EIO" });
    expect(() => streams.stderr.emit("error", error)).toThrow(error);
    expect(report).not.toHaveBeenCalled();
    dispose();
  });
});
