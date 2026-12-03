// SPEC §7 "Brief components", EditionMasthead: the dateline "MORNING BRIEF · TAIPEI" (+ " · DATA-ONLY EDITION" or
// " · PARTIAL EDITION"); the one h1, longDate(date); mastheadLine(); editionNotice() (role="note"). The Gap
// headline moved to the Gap section, so the top of the page is the date and then today's Lead (§0.4 row 187).
// The two page-text lines are counted (`data-words`); the dateline and the date are not. No <header> element:
// the page's one banner landmark is the site masthead (§7 Accessibility).
import type { Brief } from "@/lib/schema/brief";
import { longDate } from "@/lib/format";
import { editionNotice, mastheadLine } from "@/lib/page-text";
import { Counted } from "@/components/ui/Counted";
import { Dateline } from "@/components/layout/chrome";

export interface EditionMastheadProps {
  brief: Brief;
}

/** The dateline's words (CSS shows them upper case). */
const EDITION_DATELINE: Record<Brief["edition"], string> = {
  full: "Morning brief · Taipei",
  partial: "Morning brief · Taipei · Partial edition",
  data_only: "Morning brief · Taipei · Data-only edition",
};

export function EditionMasthead({ brief }: EditionMastheadProps) {
  const notice = editionNotice(brief);
  return (
    <div className="mb-2">
      <Dateline>{EDITION_DATELINE[brief.edition]}</Dateline>
      <h1 className="brief-h1 mt-2">{longDate(brief.date)}</h1>
      <p className="mt-2 font-mono text-[12px] tracking-[0.04em] text-muted tabular-nums">
        <Counted text={mastheadLine(brief)} />
      </p>
      {notice ? (
        <p role="note" className="mt-3 max-w-[72ch] border-l-2 border-rule bg-[var(--badge-mix)] px-3 py-2 text-[14px] leading-[1.5] text-fg">
          <Counted text={notice} />
        </p>
      ) : null}
    </div>
  );
}
