/** A read medicine line, said back in plain words. */
import { msg, t } from "../i18n";
import type { Food, Form, Medicine, Time } from "./explain/medicines";
import { decimal, whole } from "./format";

export const TIMES: Record<Time, string> = { morning: msg("Morning"), noon: msg("Noon"), evening: msg("Evening"), bedtime: msg("At bedtime") };
export const FOODS: Record<Food, string> = { before: msg("before food"), with: msg("with food"), after: msg("after food") };
const FORMS: Record<Form, string> = {
  tablet: msg("tablet"),
  capsule: msg("capsule"),
  ml: msg("millilitres"),
  puff: msg("puff"),
  drop: msg("drop"),
  sachet: msg("sachet"),
  injection: msg("injection"),
  unit: msg("units"),
  suppository: msg("suppository"),
};

const number = (value: number) => (Number.isInteger(value) ? whole(value) : decimal(value, 1));

export const nameOf = (m: Medicine) => [m.name, m.strength].filter(Boolean).join(" ");
export const amountOf = (m: Medicine) => (m.form ? `${number(m.amount ?? 1)} × ${t(FORMS[m.form])}` : "");

export function howOften(m: Medicine): string {
  if (m.everyHours) return t("Every {hours} hours", { hours: whole(m.everyHours) });
  if (m.everyDays === 7) return t("Once a week");
  if (m.everyDays === 2) return t("Every other day");
  if (m.perDay === 1) return t("Once a day");
  if (m.perDay) return t("{count} times a day", { count: whole(m.perDay) });
  return m.asNeeded ? "" : t("How often: not read, ask your pharmacist");
}

export const instructions = (m: Medicine) =>
  [amountOf(m), howOften(m), m.asNeeded ? t("only when needed") : "", m.food ? t(FOODS[m.food]) : "", m.days ? t("for {days} days", { days: whole(m.days) }) : ""]
    .filter(Boolean)
    .join(" · ");
