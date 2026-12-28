/** A letter to question a bill or to appeal a refusal, ready to edit. */
import { t } from "../i18n";
import type { Bill, Refusal } from "./explain/bill";
import { numbers } from "./format";

export function letter(bill: Bill, refusals: Refusal[], help = false): string {
  const points = [...bill.problems.map((p) => `- ${t(p.message, numbers(p.values))}`), ...refusals.map((r) => `- ${t(r.argument)}`)];
  return [
    refusals.length ? t("Appeal against a refused claim") : t("Questions about my bill"),
    "",
    t("To whom it may concern,"),
    "",
    refusals.length ? t("I ask you to review the decision on my claim.") : t("I have read my bill and ask you to check it."),
    "",
    ...(points.length ? points : [`- ${t("Please send me an itemised bill with the date and description of every charge.")}`]),
    "",
    ...(help ? [t("If I cannot pay this in full, please tell me about financial help, charity care or a payment plan, and how to apply."), ""] : []),
    t("Please answer in writing, and do not pass this bill to debt collection while it is being reviewed."),
    "",
    t("Thank you,"),
    t("[Your name, date and file number]"),
  ].join("\n");
}
