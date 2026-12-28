/**
 * Check a medical bill's own arithmetic, look for repeated charges, explain common items and
 * read the reason a claim was refused. Nothing here knows what a service should cost.
 */
import { msg } from "../../i18n";
import { plainDigits } from "../deid/rules";

export interface BillLine {
  line: string;
  text: string;
  quantity?: number;
  unit?: number;
  amount: number;
  explanation?: string;
}

export interface Problem {
  message: string;
  values: Record<string, string | number>;
}

export interface Bill {
  lines: BillLine[];
  total?: number;
  sum: number;
  problems: Problem[];
}

const TOTAL = /^\s*(?:grand\s+total|total(?:\s+(?:amount|due|à payer))?|amount due|balance due|المجموع(?: الكلي)?|الإجمالي|المبلغ المستحق|gesamt(?:betrag|summe)?|summe|importe total|totale|importo totale|valor total|итого(?: к оплате)?|कुल(?: देय राशि| योग)?|总计|合计|应付总额)/iu;
const NUMBER = String.raw`\d{1,3}(?:[ ,.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const MONEY = String.raw`(?:[$€£¥₹]|EGP|USD|EUR|SAR|AED|R\$|جنيه|ج\.م|ر\.س|руб\.?|元)`;
const TRAILING = new RegExp(String.raw`(?:^|\s|[:|;])(?:${MONEY}\s?)?(${NUMBER})(?:\s?${MONEY})?\s*$`, "u");
// "text,qty,unit,amount": comma-separated plain numbers at the end of the line.
const CSV = /^(.*?[^\d\s,.][^,]*?(?:,[^,\d][^,]*?)*)((?:,\s*(?:\d+(?:\.\d+)?)?){2,})\s*$/u;

/** "1,250.00", "1.250,00" and "1 250" all mean the same. */
export function amountOf(written: string): number {
  let text = written.replace(/\s/g, "");
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  const decimal = comma >= 0 && dot >= 0 ? Math.max(comma, dot) : Math.max(comma, dot) >= 0 && text.length - Math.max(comma, dot) !== 4 ? Math.max(comma, dot) : -1;
  if (decimal >= 0) text = `${text.slice(0, decimal).replace(/[.,]/g, "")}.${text.slice(decimal + 1)}`;
  else text = text.replace(/[.,]/g, "");
  return Number(text);
}

const ITEMS: [RegExp, string][] = [
  [/room|board|bed|ward|إقامة|غرفة|zimmer|habitación|chambre|camera|quarto|diária|палат|कमरा|床位|住院费/iu, msg("Your bed and basic care for each day in hospital.")],
  [/icu|intensive care|عناية مركزة|intensiv|cuidados intensivos|réanimation|terapia intensiva|реаним|重症/iu, msg("Intensive care: close monitoring and treatment, charged by day or hour.")],
  [/emergency|طوارئ|notfall|urgencias|urgences|pronto soccorso|emergência|скорая|आपातकाल|急诊/iu, msg("The emergency department's fee for seeing you, often set by how complex the visit was.")],
  [/an(?:a)?esthesi|تخدير|anästhesie|anestesi|anesthési|анестези|麻醉|बेहोशी/iu, msg("Putting you to sleep or numbing for a procedure, usually charged by time.")],
  [/surger|operat|theat|عملية|جراح|chirurg|cirug|хирург|手术|ऑपरेशन/iu, msg("The operation, or the use of the operating room.")],
  [/blood count|cbc|lab|culture|panel|تحليل|صورة دم|labor|analis|análi|hemogram|blutbild|analyse|анализ|化验|血常规|जाँच/iu, msg("Laboratory tests on your blood or other samples.")],
  [/x-?ray|ct\b|mri|ultrasound|scan|radiolog|أشعة|röntgen|radiograf|radiograph|échograph|рентген|узи|X光|超声|एक्स-रे/iu, msg("Pictures of the inside of the body, and a specialist reading them.")],
  [/pharm|drug|medicat|tablet|injection|دواء|أدوية|apotheke|medikament|farmac|pharmacie|лекарств|药|दवा/iu, msg("Medicines given to you. Ask for the list with names and amounts.")],
  [/suppl|consumable|kit|dressing|مستلزمات|verbrauch|material|fournitures|consumabil|расходн|耗材|सामग्री/iu, msg("Disposable items such as gloves, tubes and dressings.")],
  [/consult|visit fee|physician|doctor|كشف|استشارة|visite|consulta|консульт|诊察|परामर्श/iu, msg("A doctor's assessment or advice.")],
  [/ambulance|إسعاف|krankenwagen|ambulancia|ambulanza|ambulância|救护|एम्बुलेंस/iu, msg("Transport by ambulance.")],
  [/facility|service fee|رسوم خدمة|frais|administrat|管理费/iu, msg("A charge for using the hospital itself. Ask what it covers.")],
  [/physio|therapy|علاج طبيعي|physiotherap|fisioter|kinés|физиотер|理疗|康复/iu, msg("Exercise or other therapy sessions.")],
];
const VAGUE = /^\s*(?:misc(?:ellaneous)?|other|others|services?|charges?|fees?|supplies|sundries|متنوعات|أخرى|sonstiges|varios|divers|varie|diversos|अन्य|विविध|прочее|其他)\s*$/iu;

export function readBill(input: string): Bill {
  const lines: BillLine[] = [];
  let total: number | undefined;
  for (const raw of input.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    let text = plainDigits(line);
    const numbers: (number | undefined)[] = [];
    const csv = CSV.exec(text);
    if (csv) {
      text = csv[1]!;
      numbers.push(...csv[2]!.split(",").slice(1).map((n) => (n.trim() ? Number(n) : undefined)));
    } else {
      for (let found = TRAILING.exec(text); found && numbers.length < 3; found = TRAILING.exec(text)) {
        numbers.unshift(amountOf(found[1]!));
        text = text.slice(0, found.index).replace(/[\s:|;.]+$/u, "");
      }
    }
    const amount = numbers.at(-1);
    if (amount === undefined || Number.isNaN(amount)) continue; // a heading or an address
    if (TOTAL.test(text)) {
      total = amount;
      continue;
    }
    const item: BillLine = { line, text: text.trim(), amount };
    if (numbers.length >= 3) [item.quantity, item.unit] = [numbers.at(-3), numbers.at(-2)];
    else if (numbers.length === 2 && Number.isInteger(numbers[0]) && numbers[0]! < 100) item.quantity = numbers[0];
    else if (numbers.length === 2) item.unit = numbers[0];
    item.explanation = ITEMS.find(([pattern]) => pattern.test(item.text))?.[1];
    if (item.text) lines.push(item);
  }

  const sum = Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
  const problems: Problem[] = [];
  for (const l of lines) {
    if (l.quantity !== undefined && l.unit !== undefined && Math.abs(l.quantity * l.unit - l.amount) > 0.01) {
      problems.push({ message: msg("{item}: {quantity} × {unit} is {right}, but the bill says {amount}."), values: { item: l.text, quantity: l.quantity, unit: l.unit, right: Math.round(l.quantity * l.unit * 100) / 100, amount: l.amount } });
    }
    if (VAGUE.test(l.text)) problems.push({ message: msg("“{item}” does not say what was done. Ask for an itemised description."), values: { item: l.text } });
  }
  const same = new Map<string, BillLine[]>();
  for (const l of lines) {
    const key = `${l.text.toLocaleLowerCase()}|${l.amount}`;
    same.set(key, [...(same.get(key) ?? []), l]);
  }
  for (const group of same.values()) {
    if (group.length > 1) problems.push({ message: msg("{item} is charged {count} times. Check that it was done that many times."), values: { item: group[0]!.text, count: group.length } });
  }
  if (total !== undefined && Math.abs(total - sum) > 0.01) {
    problems.push({ message: msg("The lines add up to {sum}, but the total says {total}."), values: { sum, total } });
  }
  return { lines, total, sum, problems };
}

export interface Refusal {
  id: string;
  title: string;
  meaning: string;
  steps: string;
  argument: string;
}

const REFUSALS: (Refusal & { pattern: RegExp })[] = [
  {
    id: "authorisation", pattern: /prior auth|pre-?authori[sz]|pre-?approval|موافقة مسبقة|vorab(?:genehmigung)?|autorización previa|accord préalable|autorizzazione preventiva|autorização prévia|предварительн\p{L}* (?:согласован|разрешен)|पूर्व अनुमति|事先授权|预授权/iu,
    title: msg("Approval was needed first"), meaning: msg("The insurer says the service needed its permission before it was done."),
    steps: msg("Ask your doctor's office whether approval was requested. If it was an emergency, say so: emergencies usually do not need approval first."),
    argument: msg("The service was medically urgent, or approval was requested. Please review it after the fact and tell me what records you need."),
  },
  {
    id: "necessity", pattern: /medical(?:ly)? necess|not medically|ضرورة طبية|medizinisch(?:e)? notwendig|necesidad médica|nécessité médicale|necessità medica|necessidade médica|медицинск\p{L}* необходим|चिकित्सकीय आवश्यकता|医学必要|医疗必要/iu,
    title: msg("Judged not medically necessary"), meaning: msg("The insurer does not think the service was needed for your condition."),
    steps: msg("Ask your doctor for a letter explaining why it was needed, and ask the insurer for the rule it used."),
    argument: msg("My doctor considered this service necessary for my condition. A supporting letter can be provided. Please send me the clinical criteria you applied."),
  },
  {
    id: "network", pattern: /out[\s-]of[\s-]network|not in (?:our |the )?network|خارج الشبكة|außerhalb des netzwerks|fuera de (?:la )?red|hors réseau|fuori rete|fora da rede|вне сети|नेटवर्क से बाहर|网络外/iu,
    title: msg("Provider outside the network"), meaning: msg("The hospital or doctor has no agreement with your insurer."),
    steps: msg("Ask whether it was an emergency or whether no provider in the network was available: either can change the decision."),
    argument: msg("I had no reasonable choice of a network provider for this service. Please process it at the in-network rate."),
  },
  {
    id: "duplicate", pattern: /duplicate|already (?:been )?(?:paid|processed)|مكرر|doppel|duplicad|doublon|duplicat|дублик|повторн\p{L}* подач|डुप्लिकेट|重复/iu,
    title: msg("Counted as a repeat claim"), meaning: msg("The insurer believes it already handled this charge."),
    steps: msg("Compare the dates and services with your earlier statements. Ask the hospital to show they were separate."),
    argument: msg("These are separate services, not the same claim twice. Please compare the dates and records."),
  },
  {
    id: "late", pattern: /timely filing|filed (?:too )?late|deadline|خارج المدة|تأخر|verspätet|frist|fuera de plazo|hors délai|oltre i termini|fora do prazo|срок подачи|समय सीमा|超过时限|逾期/iu,
    title: msg("Sent in too late"), meaning: msg("The claim arrived after the insurer's deadline."),
    steps: msg("Sending claims on time is often the hospital's job. Ask them for proof of when it was sent."),
    argument: msg("Please reconsider: proof of the date the claim was sent can be provided."),
  },
  {
    id: "excluded", pattern: /not (?:a )?covered|excluded|exclusion|غير مغطى|استثناء|nicht (?:abgedeckt|versichert)|no cubierto|excluido|non couvert|exclu|non coperto|não coberto|не покрывается|исключен|कवर नहीं|不在保障|除外责任/iu,
    title: msg("Not covered by your plan"), meaning: msg("The insurer says your plan does not pay for this kind of service."),
    steps: msg("Read the exclusion in your policy. Check the service was described and coded correctly."),
    argument: msg("Please quote the policy wording that excludes this service. I believe it may be covered under another benefit."),
  },
  {
    id: "eligibility", pattern: /eligib|coverage (?:had )?(?:ended|terminated)|not (?:an )?active|انتهت التغطية|kein versicherungsschutz|cobertura (?:finalizada|encerrada)|couverture (?:terminée|résiliée)|copertura (?:scaduta|cessata)|полис не действ|बीमा समाप्त|保单失效/iu,
    title: msg("Insurance not active on that date"), meaning: msg("The insurer says you were not covered when the service happened."),
    steps: msg("Find proof of cover for that date, such as a premium receipt or employer letter."),
    argument: msg("My cover was active on the date of service. Proof can be provided."),
  },
  {
    id: "information", pattern: /missing (?:information|documents)|incomplete|invalid code|coding error|معلومات ناقصة|مستندات ناقصة|unvollständig|fehlende|incompleto|falta|incomplet|manquant|mancant|неполн|не хватает|अधूरी|资料不全|缺少/iu,
    title: msg("Information missing or wrong"), meaning: msg("The claim had a gap or a mistake in its details."),
    steps: msg("This is often fixed quickly: ask the hospital to correct and resend the claim."),
    argument: msg("Please tell me exactly which information is missing so that the claim can be corrected and resent."),
  },
];

export const refusalsIn = (text: string): Refusal[] => REFUSALS.filter((r) => r.pattern.test(text));
