/**
 * A few well established dangers to ask a pharmacist about. It is a short list, not an
 * interaction checker: finding nothing does not mean a combination is safe.
 */
import { msg } from "../../i18n";
import type { Medicine } from "./medicines";
import type { Group } from "./drugs";

export interface Concern {
  message: string;
  values?: Record<string, string | number>;
}

const PAIRS: [Group[], Group[], string][] = [
  [["anticoagulant", "antiplatelet"], ["nsaid"], msg("A blood thinner with an anti-inflammatory painkiller raises the risk of bleeding: {first} and {second}.")],
  [["anticoagulant"], ["antiplatelet"], msg("Two medicines that thin the blood together raise the risk of bleeding: {first} and {second}. Make sure both are meant.")],
  [["ace", "arb"], ["potassium", "potassium_sparing"], msg("Together these can push potassium too high: {first} and {second}. A blood test is usually needed.")],
  [["ace"], ["arb"], msg("These two blood pressure medicines are not usually taken together: {first} and {second}.")],
  [["nitrate"], ["erectile"], msg("Never take these together, the blood pressure can fall dangerously: {first} and {second}.")],
  [["opioid"], ["benzodiazepine"], msg("Together these can slow breathing: {first} and {second}.")],
  [["ace", "arb", "diuretic"], ["nsaid"], msg("An anti-inflammatory painkiller can strain the kidneys with this medicine: {first} and {second}.")],
];

// The most a healthy adult should take in a day, in milligrams.
const LIMITS: Record<string, number> = { paracetamol: 4000, ibuprofen: 3200, diclofenac: 150 };

export function concerns(medicines: Medicine[]): Concern[] {
  const out: Concern[] = [];
  const each = medicines.flatMap((m) => m.drugs.map((d) => ({ ...d, medicine: m })));

  const byIngredient = new Map<string, typeof each>();
  for (const item of each) byIngredient.set(item.ingredient, [...(byIngredient.get(item.ingredient) ?? []), item]);
  for (const [ingredient, items] of byIngredient) {
    if (items.length > 1) {
      out.push({ message: msg("{ingredient} appears more than once ({names}). Taking both may be a double dose."), values: { ingredient, names: items.map((i) => i.written).join(", ") } });
    }
    const limit = LIMITS[ingredient];
    const daily = items.reduce((sum, { medicine: m }) => {
      const times = m.perDay ?? 0;
      return sum + (m.milligrams ?? 0) * (m.amount && (m.form === "tablet" || m.form === "capsule") ? m.amount : 1) * times;
    }, 0);
    if (limit && daily > limit) {
      out.push({ message: msg("As written, {ingredient} adds up to {daily} mg a day. The usual most for an adult is {limit} mg."), values: { ingredient, daily, limit } });
    }
  }

  const nsaids = [...new Set(each.filter((d) => d.group === "nsaid").map((d) => d.written))];
  if (nsaids.length > 1) out.push({ message: msg("Two anti-inflammatory painkillers should not be taken together: {names}."), values: { names: nsaids.join(", ") } });

  for (const [left, right, message] of PAIRS) {
    const first = each.find((d) => left.includes(d.group));
    const second = each.find((d) => right.includes(d.group) && d.ingredient !== first?.ingredient);
    if (first && second) out.push({ message, values: { first: first.written, second: second.written } });
  }

  for (const medicine of medicines) {
    if (!medicine.perDay && !medicine.everyDays && !medicine.times.length && !medicine.asNeeded) {
      out.push({ message: msg("How often to take {name} could not be read. Ask your pharmacist."), values: { name: medicine.name } });
    }
  }
  return out;
}
