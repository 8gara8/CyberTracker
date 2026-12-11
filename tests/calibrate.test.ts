// The calibration report (SPEC §10 Calibration follow-up): read-only, from `content/`-shaped folders.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { median, mornings, regionStats, report } from "@/scripts/calibrate";

const root = path.join(__dirname, "..");
const run = { schedule: { start: "04:30", hard_stop: "05:30" }, budgets: { agent_minutes: 30, web_fetches: 40, repair_rounds: 2, typical_items: [5, 8] as [number, number] } };

const status = (date: string, runs: object[]) => ({ date, runs }) as never;
const r = (o: object) => ({ run_id: "x", trigger: "schedule", started_at: "2026-12-01T04:30:40+08:00", finished_at: "2026-12-01T04:35:00+08:00", outcome: "published_full", edition: "full", error_code: null, data_only_published_at: "2026-12-01T04:31:00+08:00", full_published_at: "2026-12-01T04:34:30+08:00", ...o });

describe("calibrate", () => {
  it("takes the median of odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("measures the start delay from the first scheduled run from 04:15 and the margin to 05:30", () => {
    const [m] = mornings([status("2026-12-01", [r({})])], run);
    expect(m!.startDelayMin).toBeCloseTo(40 / 60, 5);
    expect(m!.marginMin).toBeCloseTo(55.5, 5);
    expect(m!.manual).toBe(false);
  });

  it("leaves a manual morning out of the delay and margin", () => {
    const [m] = mornings([status("2026-12-01", [r({ trigger: "manual", started_at: "2026-12-01T09:50:00+08:00", full_published_at: "2026-12-01T09:56:00+08:00" })])], run);
    expect(m!.manual).toBe(true);
    expect(m!.startDelayMin).toBeNull();
    expect(m!.marginMin).toBeNull();
  });

  it("uses the retry's outcome but the scheduled run's start", () => {
    const [m] = mornings([status("2026-12-01", [r({ outcome: "failed", error_code: "E_VALIDATION" }), r({ trigger: "retry", started_at: "2026-12-01T04:34:00+08:00" })])], run);
    expect(m!.runs).toBe(2);
    expect(m!.outcome).toBe("published_full");
    expect(m!.startDelayMin).toBeCloseTo(40 / 60, 5);
  });

  it("totals a retry morning's runtime and resources but keeps the last run's outcome", () => {
    const b = (n: number) => ({ agent_seconds: 100 * n, web_fetches: 5 * n, repair_rounds: n, tokens_in: 1000 * n, tokens_out: 10 * n, usage: { window: "seven_day", utilization: 0.1 * n } });
    const [m] = mornings([status("2026-12-01", [
      r({ outcome: "failed", error_code: "E_VALIDATION", started_at: "2026-12-01T04:30:40+08:00", finished_at: "2026-12-01T04:34:40+08:00", budgets: b(1), validation: { codes: ["SOURCE_TIER"] } }),
      r({ trigger: "retry", started_at: "2026-12-01T04:34:50+08:00", finished_at: "2026-12-01T04:38:50+08:00", budgets: b(2), validation: { codes: ["SOURCE_ORPHAN"] } }),
    ])], run);
    expect(m).toMatchObject({ outcome: "published_full", errorCode: null, runMin: 8, agentSeconds: 300, fetches: 15, repairs: 3, tokensIn: 3000, tokensOut: 30 });
    expect(m!.usage).toBeCloseTo(0.2, 5);
    expect(m!.codes).toEqual(["SOURCE_TIER", "SOURCE_ORPHAN"]);
  });

  it("finds the level a region is held at most often", () => {
    const row = (level: string) => ({ regions: { rows: [{ code: "US", level, rule_id: null, fired: [] }] } }) as never;
    const [s] = regionStats([row("elevated"), row("elevated"), row("elevated"), row("elevated"), row("baseline")]);
    expect(s).toMatchObject({ code: "US", days: 5, topLevel: "elevated", topShare: 0.8 });
  });

  it("prints all three sections for the sample content and writes nothing", () => {
    const content = path.join(root, "fixtures", "site-content");
    const before = fs.readdirSync(content).sort();
    const days = fs.readdirSync(path.join(content, "status")).map((f) => f.slice(0, 10)).sort();
    const text = report({ from: days[0]!, to: days[days.length - 1]!, contentDir: content, configDir: path.join(root, "config") });
    expect(text).toContain("## 1. Mornings");
    expect(text).toContain("## 2. Region levels");
    expect(text).toContain("## 3. Items against ranking");
    expect(fs.readdirSync(content).sort()).toEqual(before);
  });

  it("exits 2 on a bad range", async () => {
    const { spawnSync } = await import("node:child_process");
    const res = spawnSync("npx", ["tsx", "scripts/calibrate.ts", "--from", "2026-12-05", "--to", "2026-12-01"], { cwd: root, encoding: "utf8", env: { ...process.env, TMPDIR: os.tmpdir() } });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("usage:");
  }, 60000);
});
