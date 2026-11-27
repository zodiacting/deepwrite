import { execFile } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: {}, dialog: {} }));
vi.mock("node:child_process", () => ({ execFile: vi.fn() }));

import {
  foreignAppProcesses,
  listAppProcesses,
  parseAppProcesses
} from "./update-install-guard";

const EXE =
  "C:\\Users\\writer\\AppData\\Local\\Programs\\DeepWrite\\DeepWrite.exe";
const OWN = 100;

describe("update install guard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("queries and matches 毛毛写作.exe with UTF-8 PowerShell output", async () => {
    const path = "C:\\Users\\writer\\毛毛写作\\毛毛写作.exe";
    vi.mocked(execFile).mockImplementationOnce(
      (_file, _args, _options, callback) => {
        (callback as (error: Error | null, stdout: string) => void)(
          null,
          `200\t900\t${path}\r\n`
        );
        return {} as ReturnType<typeof execFile>;
      }
    );
    const rows = await listAppProcesses(path);
    expect(foreignAppProcesses(rows, path, OWN)).toEqual([
      { pid: 200, parentPid: 900, path }
    ]);
    expect(execFile).toHaveBeenCalledWith(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        expect.stringContaining("Name = '毛毛写作.exe'")
      ],
      expect.objectContaining({ encoding: "utf8" }),
      expect.any(Function)
    );
    const script = vi.mocked(execFile).mock.calls[0]![1]!.at(-1)!;
    expect(script).toMatch(
      /^\[Console\]::OutputEncoding = \[System.Text.Encoding\]::UTF8; \$OutputEncoding = \[System.Text.Encoding\]::UTF8; Get-CimInstance/u
    );
  });

  it.each([
    "",
    "   ",
    "a".repeat(256),
    "bad'name.exe",
    'bad"name.exe',
    "bad;name.exe",
    "bad$name.exe",
    "bad`name.exe",
    "bad|name.exe",
    "bad&name.exe",
    "bad\nname.exe"
  ])("rejects unsafe or invalid executable names: %j", async (name) => {
    expect(await listAppProcesses(name)).toEqual([]);
    expect(execFile).not.toHaveBeenCalled();
  });

  it("parses process rows and skips lines without a path", () => {
    expect(
      parseAppProcesses(
        `100\t7\t${EXE}\r\n200\t300\t\r\nnoise\r\n400\t500\t${EXE}\r\n`
      )
    ).toEqual([
      { pid: 100, parentPid: 7, path: EXE },
      { pid: 400, parentPid: 500, path: EXE }
    ]);
  });

  it("counts processes outside the app's own tree", () => {
    const rows = [
      { pid: OWN, parentPid: 7, path: EXE },
      { pid: 101, parentPid: OWN, path: EXE },
      { pid: 102, parentPid: 101, path: EXE },
      // An MCP bridge started by an agent client.
      { pid: 200, parentPid: 900, path: EXE.toLowerCase() },
      // Another installation is not this one's concern.
      { pid: 300, parentPid: 900, path: "D:\\Other\\DeepWrite.exe" }
    ];

    expect(foreignAppProcesses(rows, EXE, OWN).map((row) => row.pid)).toEqual([
      200
    ]);
  });

  it("stops walking a parent cycle", () => {
    const rows = [
      { pid: 200, parentPid: 201, path: EXE },
      { pid: 201, parentPid: 200, path: EXE }
    ];

    expect(foreignAppProcesses(rows, EXE, OWN)).toHaveLength(2);
  });
});
