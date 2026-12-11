// The calibration report (SPEC §10 Calibration follow-up): `npm run calibrate -- --from D --to D`. Read-only
// over `content/` (or `CT_CONTENT_DIR`) and `config/`: it writes nothing unless `--out FILE` is given, never
// touches the network and never changes `content/`. It prints three sections as Markdown:
//   1. Mornings: start delay, publish times, run minutes, agent minutes, fetches, repairs, tokens and the
//      weekly usage reading for each date, the 05:30 margin, and any budget close to its cap.
//   2. Region levels: days at each level per region, regions held at one level on more than 80% of days, and
//      rules that never fired (§5.11).
//   3. Items against ranking: published items by kind, severity and AI role, items per day against the
//      typical range, and the ranked, kept and deep-read candidate counts (§5.12).
// Exit 0 printed, 2 usage error or an unreadable folder.

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { isValidDate } from "../lib/dates";

// ── Inputs ───────────────────────────────────────────────────────────────────────────────────────

/** The parts of a status run that the report reads (lib/schema/status.ts holds the full shape). */
interface RunRow {
  run_id: string;
  trigger: string;
  started_at: string;
  finished_at: string | null;
  outcome: string;
  edition: string | null;
  error_code: string | null;
  data_only_published_at: string | null;
  full_published_at: string | null;
  budgets?: {
    agent_seconds: number | null;
    web_fetches: number | null;
    repair_rounds: number | null;
    tokens_in: number | null;
    tokens_out: number | null;
    usage: { window: string; utilization: number } | null;
  };
  candidates?: { ranked: number; kept: number; deep_read: number } | null;
  validation?: { codes: string[] };
}

interface StatusJson { date: string; runs: RunRow[] }

interface BriefJson {
  date: string;
  edition: string;
  regions: { rows: { code: string; level: string; rule_id: string | null; fired: { rule_id: string }[] }[] };
  items: { kind: string; severity: string; ai_role: string }[];
}

interface RunConfig {
  schedule: { start: string; hard_stop: string };
  budgets: { agent_minutes: number; web_fetches: number; repair_rounds: number; typical_items: [number, number] };
}

interface RegionsConfig { regions: { code: string }[]; rules: { id: string; level: string; regions: string[] }[] }

export interface Options { from: string; to: string; contentDir: string; configDir: string }

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

function dates(contentDir: string, sub: string, from: string, to: string): string[] {
  const dir = path.join(contentDir, sub);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((f) => /^(\d{4}-\d{2}-\d{2})\.json$/.exec(f)?.[1])
    .filter((d): d is string => d !== undefined && d >= from && d <= to)
    .sort();
}

// ── Small helpers ────────────────────────────────────────────────────────────────────────────────

export const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const minutesBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 60000;
const clock = (iso: string | null) => (iso ? iso.slice(11, 16) : "-");
const num = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "-" : n.toFixed(d));
const pct = (n: number, of: number) => (of === 0 ? "-" : `${Math.round((100 * n) / of)}%`);
const count = <T>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};
const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

// ── 1. Mornings ──────────────────────────────────────────────────────────────────────────────────

export interface Morning {
  date: string;
  runs: number;
  outcome: string;
  errorCode: string | null;
  /** Minutes after the scheduled start for the first scheduled run from 04:15; null on a manual morning. */
  startDelayMin: number | null;
  manual: boolean;
  fullAt: string | null;
  dataOnlyAt: string | null;
  runMin: number | null;
  /** Minutes from the full edition to the 05:30 hard stop; null when no full edition. */
  marginMin: number | null;
  agentSeconds: number | null;
  fetches: number | null;
  repairs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  usage: number | null;
  codes: string[];
}

/** The sum of the numbers a morning's runs recorded; null when none recorded one. */
const sum = (xs: (number | null | undefined)[]): number | null => {
  const got = xs.filter((x): x is number => typeof x === "number");
  return got.length ? got.reduce((a, b) => a + b, 0) : null;
};

/**
 * One row per status date. The outcome, error code and publish times come from the date's last run (the one
 * that decided the edition); run minutes, agent seconds, fetches, repairs, tokens and validation codes are
 * totals over every run that morning, since a retry spends them too. Usage is the last run's reading.
 */
export function mornings(statuses: StatusJson[], run: RunConfig): Morning[] {
  const [h, m] = run.schedule.hard_stop.split(":").map(Number) as [number, number];
  const [sh, sm] = run.schedule.start.split(":").map(Number) as [number, number];
  return statuses.filter((s) => s.runs.length > 0).map((s) => {
    const r = s.runs[s.runs.length - 1]!;
    const startMin = (x: string) => minutesBetween(`${s.date}T${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}:00+08:00`, x);
    const stop = `${s.date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+08:00`;
    const scheduled = s.runs.find((x) => x.trigger === "schedule" && x.started_at.slice(11, 16) >= "04:15");
    const manual = r.trigger === "manual";
    return {
      date: s.date,
      runs: s.runs.length,
      outcome: r.outcome,
      errorCode: r.error_code,
      startDelayMin: scheduled ? startMin(scheduled.started_at) : null,
      manual,
      fullAt: r.full_published_at,
      dataOnlyAt: s.runs.find((x) => x.data_only_published_at)?.data_only_published_at ?? null,
      runMin: sum(s.runs.map((x) => (x.finished_at ? minutesBetween(x.started_at, x.finished_at) : null))),
      marginMin: r.full_published_at && !manual ? minutesBetween(r.full_published_at, stop) : null,
      agentSeconds: sum(s.runs.map((x) => x.budgets?.agent_seconds)),
      fetches: sum(s.runs.map((x) => x.budgets?.web_fetches)),
      repairs: sum(s.runs.map((x) => x.budgets?.repair_rounds)),
      tokensIn: sum(s.runs.map((x) => x.budgets?.tokens_in)),
      tokensOut: sum(s.runs.map((x) => x.budgets?.tokens_out)),
      usage: r.budgets?.usage?.utilization ?? null,
      codes: s.runs.flatMap((x) => x.validation?.codes ?? []),
    };
  });
}

function morningsSection(rows: Morning[], run: RunConfig, from: string, to: string, missing: string[]): string {
  const out: string[] = ["## 1. Mornings", ""];
  const nums = (f: (r: Morning) => number | null) => rows.map(f).filter((x): x is number => x !== null);
  const outcomes = count(rows, (r) => r.outcome);
  out.push(`${rows.length} status files from ${from} to ${to}. Outcomes: ${[...outcomes].map(([k, v]) => `${k} ${v}`).join(", ")}.`);
  if (missing.length) out.push(`No status file for: ${missing.join(", ")}.`);
  const errors = count(rows.filter((r) => r.errorCode), (r) => r.errorCode!);
  if (errors.size) out.push(`Error codes: ${[...errors].map(([k, v]) => `${k} ${v}`).join(", ")}.`);
  out.push("");

  const fullMargins = nums((r) => r.marginMin);
  const runMins = nums((r) => r.runMin);
  const agentMin = nums((r) => (r.agentSeconds === null ? null : r.agentSeconds / 60));
  const delays = nums((r) => r.startDelayMin);
  const manualDays = rows.filter((r) => r.manual).map((r) => r.date);
  const tokens = nums((r) => (r.tokensIn === null ? null : r.tokensIn + (r.tokensOut ?? 0)));
  out.push(table(["Measure", "Median", "Max", "Min", "Budget or limit"], [
    ["Start delay after 04:30 (min)", num(median(delays), 1), num(Math.max(...delays), 1), num(Math.min(...delays), 1), "-"],
    ["Run time (min, all attempts)", num(median(runMins), 1), num(Math.max(...runMins), 1), num(Math.min(...runMins), 1), "-"],
    ["Agent time (min, all attempts)", num(median(agentMin), 1), num(Math.max(...agentMin), 1), num(Math.min(...agentMin), 1), `${run.budgets.agent_minutes}`],
    ["Web fetches (all attempts)", num(median(nums((r) => r.fetches))), num(Math.max(...nums((r) => r.fetches))), num(Math.min(...nums((r) => r.fetches))), `${run.budgets.web_fetches}`],
    ["Repair rounds (all attempts)", num(median(nums((r) => r.repairs))), num(Math.max(...nums((r) => r.repairs))), num(Math.min(...nums((r) => r.repairs))), `${run.budgets.repair_rounds}`],
    ["Tokens in plus out (thousands, all attempts)", num((median(tokens) ?? 0) / 1000), num(Math.max(...tokens) / 1000), num(Math.min(...tokens) / 1000), "-"],
    ["Minutes from the full edition to 05:30", num(median(fullMargins), 1), num(Math.max(...fullMargins), 1), num(Math.min(...fullMargins), 1), "thin under 30"],
  ]));
  out.push("");

  const thin = rows.filter((r) => r.marginMin !== null && r.marginMin < 30);
  const nearCap = rows.filter((r) =>
    (r.agentSeconds !== null && r.agentSeconds > run.budgets.agent_minutes * 60 * 0.8) ||
    (r.fetches !== null && r.fetches > run.budgets.web_fetches * 0.8));
  const usageTop = rows.filter((r) => r.usage !== null).sort((a, b) => b.usage! - a.usage!).slice(0, 5);
  if (manualDays.length) out.push(`- Left out of the start delay and 05:30 margin: ${manualDays.join(", ")} (a manual run).`);
  out.push(`- Full editions with under 30 minutes to the 05:30 stop: ${thin.length ? thin.map((r) => r.date).join(", ") : "none"}.`);
  out.push(`- Mornings over 80% of the agent-time or fetch budget: ${nearCap.length ? nearCap.map((r) => r.date).join(", ") : "none"}.`);
  out.push(`- Highest weekly-usage readings at the run: ${usageTop.map((r) => `${r.date} ${pct(r.usage!, 1)}`).join(", ") || "none"}.`);
  const limited = rows.filter((r) => r.errorCode === "E_LIMIT");
  if (limited.length) {
    out.push(`- E_LIMIT: ${limited.map((r) => `${r.date} (usage ${r.usage === null ? "-" : pct(r.usage, 1)})`).join(", ")}.`);
  }
  const codes = count(rows.flatMap((r) => r.codes.map((c) => ({ c }))), (x) => x.c);
  const topCodes = [...codes].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (topCodes.length) out.push(`- Validation codes seen across runs: ${topCodes.map(([k, v]) => `${k} ${v}`).join(", ")}.`);
  out.push("", "<details><summary>Every morning</summary>", "");
  out.push(table(
    ["Date", "Runs", "Outcome", "Error", "Delay", "Data-only", "Full", "Run min", "Agent s", "Fetches", "Repairs", "Tokens k", "Usage"],
    rows.map((r) => [r.date, `${r.runs}`, r.outcome, r.errorCode ?? "-", num(r.startDelayMin, 1), clock(r.dataOnlyAt), clock(r.fullAt),
      num(r.runMin, 1), num(r.agentSeconds), num(r.fetches), num(r.repairs),
      num(r.tokensIn === null ? null : (r.tokensIn + (r.tokensOut ?? 0)) / 1000), r.usage === null ? "-" : pct(r.usage, 1)]),
  ));
  out.push("", "</details>", "");
  return out.join("\n");
}

// ── 2. Region levels ─────────────────────────────────────────────────────────────────────────────

export interface RegionStats {
  code: string;
  days: number;
  levels: Map<string, number>;
  topLevel: string;
  topShare: number;
}

export function regionStats(briefs: BriefJson[]): RegionStats[] {
  const byCode = new Map<string, string[]>();
  for (const b of briefs) for (const r of b.regions.rows) byCode.set(r.code, [...(byCode.get(r.code) ?? []), r.level]);
  return [...byCode].map(([code, levels]) => {
    const c = count(levels, (l) => l);
    const [topLevel, top] = [...c].sort((a, b) => b[1] - a[1])[0]!;
    return { code, days: levels.length, levels: c, topLevel, topShare: top / levels.length };
  });
}

function regionsSection(briefs: BriefJson[], cfg: RegionsConfig): string {
  const out: string[] = ["## 2. Region levels", ""];
  const stats = regionStats(briefs);
  const levelNames = ["baseline", "elevated", "high", "critical"];
  out.push(`${briefs.length} briefs. Days at each level:`, "");
  out.push(table(["Region", "Days", ...levelNames, "Top level", "Share"],
    stats.map((s) => [s.code, `${s.days}`, ...levelNames.map((l) => `${s.levels.get(l) ?? 0}`), s.topLevel, pct(s.topShare, 1)])));
  out.push("");
  const held = stats.filter((s) => s.topShare > 0.8);
  out.push(`- Held at one level on more than 80% of days: ${held.length ? held.map((s) => `${s.code} (${s.topLevel}, ${pct(s.topShare, 1)})`).join(", ") : "none"}.`);

  const fired = count(briefs.flatMap((b) => b.regions.rows.flatMap((r) => r.fired.map((f) => ({ id: f.rule_id, code: r.code })))), (x) => x.id);
  const topRule = count(briefs.flatMap((b) => b.regions.rows.filter((r) => r.rule_id).map((r) => ({ id: r.rule_id! }))), (x) => x.id);
  const never = cfg.rules.filter((r) => !fired.has(r.id));
  out.push(`- Rules that never fired: ${never.length ? never.map((r) => `${r.id} (${r.level})`).join(", ") : "none"}.`, "");
  out.push(table(["Rule", "Level", "Regions", "Days fired (region-days)", "Set the level (region-days)"],
    cfg.rules.map((r) => [r.id, r.level, r.regions.join(" "), `${fired.get(r.id) ?? 0}`, `${topRule.get(r.id) ?? 0}`])));
  out.push("");
  return out.join("\n");
}

// ── 3. Items against ranking ─────────────────────────────────────────────────────────────────────

function itemsSection(briefs: BriefJson[], rows: Morning[], statuses: StatusJson[], run: RunConfig): string {
  const out: string[] = ["## 3. Items against ranking", ""];
  const full = briefs.filter((b) => b.edition === "full" || b.edition === "partial"); // a partial edition is an editorial one with stale feeds
  const items = full.flatMap((b) => b.items);
  const perDay = full.map((b) => b.items.length);
  const [lo, hi] = run.budgets.typical_items;
  out.push(`${full.length} full and partial editions, ${items.length} items; items per day median ${num(median(perDay), 1)} (typical ${lo} to ${hi}), ` +
    `${perDay.filter((n) => n < lo).length} days below ${lo}, ${perDay.filter((n) => n > hi).length} above ${hi}.`, "");
  const dist = (label: string, key: (i: BriefJson["items"][number]) => string) =>
    `- By ${label}: ${[...count(items, key)].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} (${pct(v, items.length)})`).join(", ")}.`;
  out.push(dist("kind", (i) => i.kind), dist("severity", (i) => i.severity), dist("AI role", (i) => i.ai_role), "");
  const cands = statuses.flatMap((s) => s.runs.slice(-1)).map((r) => r.candidates).filter((c): c is NonNullable<typeof c> => !!c);
  out.push(`- Candidates per run (median): ranked ${num(median(cands.map((c) => c.ranked)))}, kept ${num(median(cands.map((c) => c.kept)))}, deep-read ${num(median(cands.map((c) => c.deep_read)))}. ` +
    `Kept is capped at 40 and deep-read at 15, so items come from ${num(median(cands.map((c) => c.deep_read)))} deep reads on a typical morning.`);
  const dataOnly = rows.filter((r) => r.outcome === "published_data_only").length;
  out.push(`- Mornings that published data-only: ${dataOnly}; they carry no items and are left out of the item counts.`, "");
  return out.join("\n");
}

// ── Report ───────────────────────────────────────────────────────────────────────────────────────

export function report(o: Options): string {
  const run = readJson<RunConfig>(path.join(o.configDir, "run.json"));
  const regionsCfg = readJson<RegionsConfig>(path.join(o.configDir, "regions.json"));
  const statusDates = dates(o.contentDir, "status", o.from, o.to);
  const briefDates = dates(o.contentDir, "briefs", o.from, o.to);
  const statuses = statusDates.map((d) => readJson<StatusJson>(path.join(o.contentDir, "status", `${d}.json`)));
  const briefs = briefDates.map((d) => readJson<BriefJson>(path.join(o.contentDir, "briefs", `${d}.json`)));
  const rows = mornings(statuses, run);
  const missing: string[] = [];
  for (let t = Date.parse(`${o.from}T00:00:00Z`); t <= Date.parse(`${o.to}T00:00:00Z`); t += 86400000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (!statusDates.includes(d)) missing.push(d);
  }
  return [
    `# CyberTracker calibration report, ${o.from} to ${o.to}`,
    "",
    "Read-only over `content/` and `config/` (SPEC §10 Calibration follow-up). Times are Asia/Taipei.",
    "",
    morningsSection(rows, run, o.from, o.to, missing),
    regionsSection(briefs, regionsCfg),
    itemsSection(briefs, rows, statuses, run),
  ].join("\n");
}

function main(argv: string[]): number {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { from: { type: "string" }, to: { type: "string" }, out: { type: "string" } } }));
  } catch (e) {
    console.error(`calibrate: ${(e as Error).message}`);
    return 2;
  }
  if (!values.from || !values.to || !isValidDate(values.from) || !isValidDate(values.to) || values.from > values.to) {
    console.error("usage: npm run calibrate -- --from YYYY-MM-DD --to YYYY-MM-DD [--out FILE]");
    return 2;
  }
  const root = path.resolve(import.meta.dirname, "..");
  const contentDir = path.resolve(root, process.env.CT_CONTENT_DIR ?? "content");
  if (!fs.existsSync(contentDir)) {
    console.error(`calibrate: ${contentDir} does not exist`);
    return 2;
  }
  const text = report({ from: values.from, to: values.to, contentDir, configDir: path.join(root, "config") });
  if (values.out) fs.writeFileSync(values.out, text);
  else process.stdout.write(text);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) process.exit(main(process.argv.slice(2)));
