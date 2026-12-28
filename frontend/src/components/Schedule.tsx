/** The day at a glance: what to take when. */
import { t } from "../i18n";
import { CLOCK } from "../lib/explain/document";
import { type Medicine, slots, type Time } from "../lib/explain/medicines";
import { amountOf, FOODS, howOften, nameOf, TIMES } from "../lib/wording";
import { Table } from "./ui";

const two = (n: number) => String(n).padStart(2, "0");

export function Schedule({ medicines }: { medicines: Medicine[] }) {
  const rows = (Object.keys(TIMES) as Time[]).map((time) => ({ time, due: medicines.filter((m) => slots(m).includes(time)) })).filter((r) => r.due.length);
  const others = medicines.filter((m) => !slots(m).length);
  const item = (m: Medicine, extra: string) => (
    <li key={m.line}>
      <span className="font-medium">
        <bdi>{nameOf(m)}</bdi>
      </span>
      {extra && <span className="text-ink-soft"> — {extra}</span>}
    </li>
  );
  return (
    <Table caption={t("Your day")} head={[t("When"), t("What to take")]}>
      {rows.map(({ time, due }) => (
        <tr key={time}>
          <th scope="row" className="px-3 py-2.5 text-start align-top font-medium whitespace-nowrap">
            {t(TIMES[time])}
            <span className="block text-xs font-normal text-ink-soft">{two(CLOCK[time])}:00</span>
          </th>
          <td>
            <ul>{due.map((m) => item(m, [amountOf(m), m.food ? t(FOODS[m.food]) : ""].filter(Boolean).join(", ")))}</ul>
          </td>
        </tr>
      ))}
      {others.length > 0 && (
        <tr>
          <th scope="row" className="px-3 py-2.5 text-start align-top font-medium">
            {t("Other times")}
          </th>
          <td>
            <ul>{others.map((m) => item(m, [howOften(m), m.asNeeded ? t("only when needed") : ""].filter(Boolean).join(", ")))}</ul>
          </td>
        </tr>
      )}
    </Table>
  );
}
