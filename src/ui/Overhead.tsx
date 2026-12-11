import type { Line } from "../engine/types";
import type { Source } from "../data/schema";
import { moneyPrecise } from "./format";
import { sourceLabel } from "./Lines";

export type OverheadText = { kind: "empty" } | { kind: "ok"; value: number } | { kind: "invalid" };

/** Read the override box. Empty means "no override"; a negative or non-numeric entry is invalid, never silently zero. */
export function parseOverheadText(text: string): OverheadText {
  const t = text.trim();
  if (t === "") return { kind: "empty" };
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? { kind: "ok", value: n } : { kind: "invalid" };
}

/** What the box shows for a stored override. */
export const formatOverhead = (n: number | undefined): string => (n === undefined ? "" : String(n));

export interface OverheadPanelProps {
  /** The location's own figure, as stored: monthly, in its own (overhead) currency. */
  locationOverhead: { monthly: number; currency: string; source: Source };
  override?: number;
  /** The overhead line the engine produced; its source says whether the figure in play is an override. */
  line: Line;
  /** The currency the cost table is shown in. */
  resultCurrency: string;
  /** Contractor models carry no overhead; the engine ignores an override there. */
  contractor: boolean;
  text: string;
  onText: (text: string) => void;
  onClear: () => void;
}

/**
 * The overhead override, shown beside the cost breakdown. The input is in the overhead currency (USD today), the
 * same unit the engine's `overheadMonthly` takes. The table below keeps showing the annual line in the location
 * currency, as it always has; the panel says so when those two differ.
 */
export function OverheadPanel(props: OverheadPanelProps) {
  const { locationOverhead: loc, override, contractor } = props;
  const parsed = parseOverheadText(props.text);
  const active = !contractor && override !== undefined;
  const used = active ? override : loc.monthly;
  return (
    <section class="overhead" aria-label="Overhead">
      <h2>Overhead</h2>
      {contractor ? (
        <p class="muted">
          Contractor models carry no overhead — the invoice is the whole cost.
          {override !== undefined ? ` Your saved override of ${moneyPrecise(override, loc.currency)} a month is kept and applies again under the employee model.` : ""}
        </p>
      ) : (
        <dl class="overhead-figures">
          <div>
            <dt>Location&apos;s own figure</dt>
            <dd>
              {moneyPrecise(loc.monthly, loc.currency)} a month <span class="muted">· {sourceLabel(loc.source)}</span>
            </dd>
          </div>
          <div>
            <dt>Your override</dt>
            <dd>{active ? `${moneyPrecise(override, loc.currency)} a month` : <span class="muted">No override set</span>}</dd>
          </div>
          <div class="overhead-used">
            <dt>Used in this cost</dt>
            <dd>
              {moneyPrecise(used, loc.currency)} a month <span class="muted">· {sourceLabel(props.line.source)}</span>
            </dd>
          </div>
        </dl>
      )}
      <label>
        Override monthly overhead ({loc.currency})
        <input
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          placeholder={String(loc.monthly)}
          value={props.text}
          disabled={contractor}
          aria-invalid={parsed.kind === "invalid" ? "true" : undefined}
          onInput={(e) => props.onText((e.target as HTMLInputElement).value)}
        />
      </label>
      {parsed.kind === "invalid" && (
        <p class="error" role="alert">
          Enter 0 or more. The location&apos;s own figure is used until you do.
        </p>
      )}
      {!contractor && props.resultCurrency !== loc.currency && (
        <p class="muted">
          Entered in {loc.currency}; the table below shows the annual amount converted to {props.resultCurrency} at the month&apos;s rate.
        </p>
      )}
      {!contractor && override !== undefined && (
        <button type="button" class="linkish" onClick={props.onClear}>
          Use location figure
        </button>
      )}
    </section>
  );
}
