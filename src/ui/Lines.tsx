import type { Source } from "../data/schema";
import { toMajor, type Result } from "../engine/browser";
import { money } from "./format";

/**
 * What to print for a source with no link. A source the engine marks `verified: false` always reads as unverified,
 * even when its own name does not say so (the engine's "user override" does not). Names that already say it are left alone.
 */
export function sourceLabel(source: Source): string {
  return source.verified || /unverified/i.test(source.name) ? source.name : `${source.name} — unverified`;
}

export function Lines(props: { title: string; result: Result; employer?: boolean }) {
  const { result } = props;
  const rows = props.employer ? [...result.employer.contributions, result.employer.overhead] : [...result.employee.incomeTax, ...result.employee.social];
  return (
    <section>
      <h2>{props.title}</h2>
      <table>
        <thead>
          <tr>
            <th>Line</th>
            <th>Amount</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} data-line={l.id}>
              <td>{l.label}</td>
              <td>{money(toMajor(l.amount), result.currency)}</td>
              <td>
                <time>{l.source.asOf}</time>
                {l.source.url ? (
                  <>
                    {" "}
                    <a href={l.source.url} target="_blank" rel="noreferrer">
                      source
                    </a>
                  </>
                ) : (
                  <span class="muted"> {sourceLabel(l.source)}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
