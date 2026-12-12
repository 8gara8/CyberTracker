# Calibration, 2026-11-13 to 2026-12-11

Calibration follows SPEC §10 ("Calibration follow-up"), at `review_due` (2026-12-11), four weeks after go-live. The numbers come from `npm run calibrate -- --from 2026-11-13 --to 2026-12-11`, which reads `content/` and `config/` and changes nothing; its output is the last part of this file. Times are Asia/Taipei. This PR changes nothing under `content/`.

## What the four weeks showed

- **Reliability.** 28 editions on 29 days: 21 full, 2 partial and 5 data-only. The one missing day is 2026-11-17, when the Claude app on Kobol was signed out and the task never started (RUNBOOK now says how to spot that). Every scheduled run started within about 1.3 minutes of 04:30.
- **Margin.** The full edition was always out by 04:39, so at least 50 minutes before the 05:30 stop. The median morning takes 4 minutes of run time. The three mornings with a retry (21, 28 and 29 Nov) took 7 to 9 minutes across both attempts, and 14 Nov, with four runs (two just after midnight), 19. Counting every attempt, the agent used at most 17 minutes of its 30 (14 Nov; 8 on any other morning) and 31 of its 40 fetches (14 Nov; 13 otherwise), with one or two repair rounds in each attempt. **No change to `config/run.json`:** the budgets are caps, not targets, and the margin is not thin.
- **The five data-only mornings.** Four were `E_LIMIT` (24 to 27 Nov), when the account's weekly usage read 100%: other work on the same account used the week up, not the morning, which costs about 1.3 million tokens (median), 4.0 million on the worst retry morning and 8.9 million on 14 Nov's four runs. The fifth was `E_PUBLISH` on 11 Dec, below.
- **11 Dec.** The draft passed with one repair, then publish refused it: the Fortinet FortiManager item had only a news report as exploitation evidence, and its CVE was on KEV by the draft's test (the CVE record carries CISA's ADP KEV marker) but not by publish's (the catalog snapshot of 9 Dec did not list it, so the CVE block's `kev` was null). It was past 11:00 before anyone could publish by hand. **Fixed in this PR** (SPEC §0.4 row 189): draft mode now reads KEV from the catalog alone, as publish does, and its error says so when the record is marked and the catalog is not.
- **First-try failures** that a retry then fixed: 14 Nov (twice, the midnight run was fixed by PR #8), 21 Nov (`SEVERITY_KIND`), 28 Nov (`VENDOR_CONFIRMED`) and 29 Nov (`SOURCE_TIER`, `VENDOR_CONFIRMED`). None repeated and none looks like a rule that is too strict or a prompt that is wrong; no change.
- **Partial editions.** 16 Nov and 5 Dec, both because the CVE List's newest hourly zip had not been published when the run read it. Two in 28 is a small cost and the edition says plainly that it is partial, so I have not changed the collector. The earlier report's idea (list the release tags again before drafting) is the fix if it recurs; it needs a timed test on Kobol.

## Region levels (§5.11)

No region is held at one level on more than 80% of days (highest: EU and JP at "high" on 16 of 28, 57%; US "elevated" on 18, 64%).

- **EU and JP at "high".** Almost all of it is `agency-alert` (ANSSI and CERT-FR, and JPCERT/CC) with its 168-hour lookback, so one alert holds a region at "high" for up to a week: JPCERT's PHP and Movable Type alerts held Japan at "high" for 7 days each. From the signal ids in the briefs I replayed the age of the newest alert on each fired day: a 72-hour lookback would cut EU from 16 days to 12 and JP from 16 to 10. **Left at 168 hours, justified:** an alert stays actionable through a patch cycle, neither region is near 80%, and a shorter window would drop the "high" on the days a patch is still being rolled out. If JL finds Japan's "high" too sticky, 72 hours is the change to make (it is one number in `config/regions.json`, with a version bump).
- **Rules that never fired:** `cni-disruption` (critical), `high-breach` (high) and `home-vendor-kev` (elevated). The critical rule is meant to be rare: it needs a confirmed disruption of government or critical infrastructure reported by two publishers. `high-breach` needs a confirmed High or Critical breach of a victim in the region, and `home-vendor-kev` a KEV addition for a Taiwanese or Japanese vendor's flaw under a year old; none of the three conditions was met in the four weeks. None can be shown wrong from four weeks, and loosening a rule to make it fire is the wrong direction, so **all three stay**. `home-cert-exploitation` fired on 7 region-days but never set a level, because another rule already held the region higher.
- `regions.json` moves to version 4 with `review_due` 2027-01-08 (the Methodology page prints it), so the next review is about four weeks out.

## Ranking against the items (§5.12)

The 23 full and partial editions carry 132 items, a median of 6 a day against the typical 5 to 8 (5 days below, 2 above). Breaches are 31% of items, critical flaws 20% and exploited flaws 16%; 79% have no AI role, 14% are an AI weapon and 5% AI-found. The ranker keeps 40 of about 300 candidates and the agent deep-reads 15, so the weights are not what limits the items. Nothing here argues for a weight change: the mix follows what the feeds carry. The one thing worth watching is severity: only 1 item in 132 is "critical", which fits a scale kept for confirmed, widely exploited events.

## AI-finder list

No change (`config/ai-finders.json` stays at version 2, so no `backfill --credits --push` is needed). In the 13 weeks to 8 Dec the credited CVEs split 462 Anthropic, 107 OpenAI, 0 Google and 409 other. Google's 0 is not a missed pattern: of the 18 credit strings that name Google Big Sleep, 17 are dated 2025 and one 31 Aug 2026. The "other" 409 are mostly AISLE (630 credit strings in the prefilter list, of which about a third name one researcher), counted under "other" rather than as its own finder. Two items fit a v1.1 look: whether the "other" count should be split by finder on the page, and whether one named researcher's bulk credits should be shown separately.

## The earlier report's seven notes

1. First drafts that fail validation: four in four weeks, all fixed by the retry (above).
2. `generated_at` is the agent's guess: no failure since the early-run fix (row 185), so left.
3. CVE List hourly release late: two partial editions; left (above).
4. A weak `strongest_against` (16 Nov): the other three Mondays were sound. `routine/STYLE.md` §13 (Week in review) now says it must bear on one of the two questions or a call the brief made, and that an event that turned out not to involve AI is not evidence against the thesis (row 190). A canary rerun is optional.
5. The link check reporting a changed Microsoft page: the post-publish link checks, summed over the 28 mornings (a link can be counted on several), covered 3,880 links: 579 (15%) `unknown` (a site refused the check) and 175 broken. I have not looked at the 175 one by one; they are a candidate for the next review, not a change now.
6. Quiet weekends: 15 Nov and 22 Nov (the Sundays) published full with 4 items each against the typical 5 to 8; fine for a quiet day.
7. Usage: see `E_LIMIT` above; RUNBOOK has a note.

## v1.1 candidates

I could not read these services' terms or try their endpoints from the cloud container, so each is a recommendation to check on Kobol, not a verified finding.

- **EUVD's exploited flaws missing from CISA's list.** Recommend yes, first. ENISA's EUVD publishes an exploited-vulnerabilities list through a public API on `euvdservices.enisa.europa.eu`; the whole point is Europe-first exploitation that KEV lacks, which is what the second question needs. Before a PR: one `sources:check`-style read on Kobol to confirm it needs no key and see the record shape, then read its terms.
- **ransomware.live totals.** Recommend wait. It has a free API and a paid one, with terms at `ransomware.live/t&c`; the counts are scraped from leak sites, which rule 10 of AGENTS.md keeps out of the repo as links, so only a total could be used and the terms must allow it. Read the terms first.
- **Shadowserver exposure.** Recommend not now. Its public dashboard is useful for exposure counts of a named flaw, but its report downloads need an account and I could not confirm any keyless, reusable data. Revisit if a keyless endpoint is found.

## Design pass (§10 item 1)

The design pass happened already: PR #10 (3 Dec) moved the news ahead of the Gap and put the Gap's charts on paper cards after JL's note. JL has raised nothing since, and this PR changes no page. If JL finds something hard to read on a phone, it goes into a follow-up PR with before and after screenshots.

## Changes in this PR

`scripts/calibrate.ts` (`npm run calibrate`) and its tests; the EXPLOITED_BASIS fix; `regions.json` version 4; the STYLE.md sentence; two RUNBOOK notes; SPEC §0.4 rows 189 to 191; AGENTS.md §3. The fixtures that record `config_versions.regions` are regenerated.

---

# The generated report

## 1. Mornings

28 status files from 2026-11-13 to 2026-12-11. Outcomes: published_full 21, published_partial 2, published_data_only 5.
No status file for: 2026-11-17.
Error codes: E_LIMIT 4, E_PUBLISH 1.

| Measure | Median | Max | Min | Budget or limit |
|---|---|---|---|---|
| Start delay after 04:30 (min) | 0.7 | 1.3 | 0.5 | - |
| Run time (min, all attempts) | 4.2 | 19.3 | 2.8 | - |
| Agent time (min, all attempts) | 2.8 | 17.1 | 1.5 | 30 |
| Web fetches (all attempts) | 6 | 31 | 3 | 40 |
| Repair rounds (all attempts) | 1 | 8 | 0 | 2 |
| Tokens in plus out (thousands, all attempts) | 1280 | 8923 | 627 | - |
| Minutes from the full edition to 05:30 | 56.0 | 57.0 | 50.8 | thin under 30 |

- Left out of the start delay and 05:30 margin: 2026-11-13 (a manual run).
- Full editions with under 30 minutes to the 05:30 stop: none.
- Mornings over 80% of the agent-time or fetch budget: none.
- Highest weekly-usage readings at the run: 2026-11-24 100%, 2026-11-25 100%, 2026-11-26 100%, 2026-11-27 100%, 2026-12-11 87%.
- E_LIMIT: 2026-11-24 (usage 100%), 2026-11-25 (usage 100%), 2026-11-26 (usage 100%), 2026-11-27 (usage 100%).
- Validation codes seen across runs: SOURCE_ORPHAN 8, SOURCE_TIER 5, DATE_MISMATCH 2, VENDOR_CONFIRMED 2, ATTRIBUTION_NAMED 1, EXPLOITED_BASIS 1, TAIWAN_LENS_REQUIRED 1, TOP3_WHY 1.

<details><summary>Every morning</summary>

| Date | Runs | Outcome | Error | Delay | Data-only | Full | Run min | Agent s | Fetches | Repairs | Tokens k | Usage |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-13 | 1 | published_full | - | - | 09:51 | 09:56 | 6.8 | 302 | 11 | 1 | 1412 | 46% |
| 2026-11-14 | 4 | published_full | - | 0.6 | 00:06 | 04:38 | 19.3 | 1023 | 31 | 8 | 8923 | 1% |
| 2026-11-15 | 1 | published_full | - | 0.7 | 04:31 | 04:33 | 2.8 | 91 | 3 | 1 | 699 | 8% |
| 2026-11-16 | 1 | published_partial | - | 1.3 | 04:31 | 04:33 | 3.2 | 112 | 3 | 1 | 627 | 12% |
| 2026-11-18 | 1 | published_full | - | 0.5 | 04:30 | 04:34 | 4.4 | 182 | 8 | 1 | 1326 | 19% |
| 2026-11-19 | 1 | published_full | - | 0.5 | 04:30 | 04:34 | 4.5 | 188 | 6 | 2 | 1389 | 38% |
| 2026-11-20 | 1 | published_full | - | 0.5 | 04:30 | 04:34 | 4.4 | 180 | 6 | 1 | 1231 | 55% |
| 2026-11-21 | 2 | published_full | - | 0.8 | - | 04:37 | 7.4 | 357 | 13 | 4 | 3588 | 0% |
| 2026-11-22 | 1 | published_full | - | 0.6 | 04:31 | 04:33 | 3.9 | 136 | 9 | 1 | 1116 | 1% |
| 2026-11-23 | 1 | published_full | - | 0.5 | 04:30 | 04:33 | 4.1 | 167 | 6 | 1 | 867 | 36% |
| 2026-11-24 | 1 | published_data_only | E_LIMIT | 0.6 | 04:31 | - | 3.0 | 132 | 4 | 0 | 685 | 100% |
| 2026-11-25 | 1 | published_data_only | E_LIMIT | 0.6 | 04:31 | - | 3.4 | 152 | 3 | 0 | 808 | 100% |
| 2026-11-26 | 1 | published_data_only | E_LIMIT | 0.7 | 04:31 | - | 4.1 | 193 | 8 | 0 | 1234 | 100% |
| 2026-11-27 | 1 | published_data_only | E_LIMIT | 0.6 | 04:32 | - | 4.9 | 159 | 8 | 0 | 669 | 100% |
| 2026-11-28 | 2 | published_full | - | 0.7 | 04:31 | 04:39 | 9.3 | 472 | 13 | 4 | 4036 | 17% |
| 2026-11-29 | 2 | published_full | - | 0.7 | 04:31 | 04:38 | 8.3 | 410 | 11 | 4 | 3105 | 58% |
| 2026-11-30 | 1 | published_full | - | 0.8 | 04:31 | 04:33 | 3.0 | 102 | 3 | 1 | 661 | 59% |
| 2026-12-01 | 1 | published_full | - | 0.8 | 04:31 | 04:33 | 3.8 | 146 | 3 | 2 | 1899 | 62% |
| 2026-12-02 | 1 | published_full | - | 0.9 | 04:31 | 04:35 | 5.3 | 224 | 7 | 2 | 1985 | 63% |
| 2026-12-03 | 1 | published_full | - | 0.9 | 04:31 | 04:33 | 3.6 | 136 | 5 | 2 | 1695 | 63% |
| 2026-12-04 | 1 | published_full | - | 0.6 | 04:31 | 04:33 | 3.5 | 124 | 3 | 1 | 867 | 71% |
| 2026-12-05 | 1 | published_partial | - | 0.7 | 04:31 | 04:33 | 4.2 | 150 | 4 | 1 | 1694 | 7% |
| 2026-12-06 | 1 | published_full | - | 0.8 | 04:31 | 04:33 | 3.7 | 142 | 5 | 1 | 1141 | 10% |
| 2026-12-07 | 1 | published_full | - | 0.8 | 04:31 | 04:33 | 3.5 | 132 | 5 | 1 | 723 | 27% |
| 2026-12-08 | 1 | published_full | - | 0.8 | 04:31 | 04:35 | 5.9 | 275 | 10 | 2 | 2639 | 43% |
| 2026-12-09 | 1 | published_full | - | 0.9 | 04:31 | 04:34 | 4.9 | 209 | 4 | 1 | 1167 | 63% |
| 2026-12-10 | 1 | published_full | - | 1.0 | 04:31 | 04:34 | 5.4 | 167 | 12 | 1 | 1449 | 69% |
| 2026-12-11 | 1 | published_data_only | E_PUBLISH | 1.0 | 04:31 | - | 4.3 | 196 | 4 | 1 | 1352 | 87% |

</details>

## 2. Region levels

28 briefs. Days at each level:

| Region | Days | baseline | elevated | high | critical | Top level | Share |
|---|---|---|---|---|---|---|---|
| US | 28 | 10 | 18 | 0 | 0 | elevated | 64% |
| EU | 28 | 7 | 5 | 16 | 0 | high | 57% |
| TW | 28 | 15 | 13 | 0 | 0 | baseline | 54% |
| JP | 28 | 10 | 2 | 16 | 0 | high | 57% |

- Held at one level on more than 80% of days: none.
- Rules that never fired: cni-disruption (critical), high-breach (high), home-vendor-kev (elevated).

| Rule | Level | Regions | Days fired (region-days) | Set the level (region-days) |
|---|---|---|---|---|
| cni-disruption | critical | US EU TW JP | 0 | 0 |
| agency-alert | high | US EU TW JP | 32 | 32 |
| high-breach | high | US EU TW JP | 0 | 0 |
| serious-victim | elevated | US EU TW JP | 27 | 13 |
| campaign-target | elevated | US EU TW JP | 38 | 25 |
| home-vendor-kev | elevated | TW JP | 0 | 0 |
| home-cert-exploitation | elevated | TW JP | 7 | 0 |

## 3. Items against ranking

23 full and partial editions, 132 items; items per day median 6.0 (typical 5 to 8), 5 days below 5, 2 above 8.

- By kind: breach 41 (31%), critical_flaw 27 (20%), exploited_flaw 21 (16%), campaign 12 (9%), supply_chain 11 (8%), ai_capability 10 (8%), policy 9 (7%), ecosystem 1 (1%).
- By severity: elevated 50 (38%), watch 31 (23%), high 30 (23%), null 20 (15%), critical 1 (1%).
- By AI role: none 104 (79%), ai_weapon 19 (14%), ai_found 6 (5%), ai_target 2 (2%), ai_actor 1 (1%).

- Candidates per run (median): ranked 296, kept 40, deep-read 15. Kept is capped at 40 and deep-read at 15, so items come from 15 deep reads on a typical morning.
- Mornings that published data-only: 5; they carry no items and are left out of the item counts.
