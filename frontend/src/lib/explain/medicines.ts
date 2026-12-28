/**
 * Read a prescription line in any of the ten languages into how much, how often, when and how
 * long. What cannot be read is left empty and said so: nothing is guessed.
 */
import { plainDigits } from "../deid/rules";
import { drugsIn, type Drug } from "./drugs";

export type Time = "morning" | "noon" | "evening" | "bedtime";
export type Food = "before" | "with" | "after";
export type Form = "tablet" | "capsule" | "ml" | "puff" | "drop" | "sachet" | "injection" | "unit" | "suppository";

export interface Medicine {
  line: string;
  name: string;
  drugs: (Drug & { written: string })[];
  strength?: string; // "500 mg", as written
  milligrams?: number; // per dose unit, when written in mg or g
  amount?: number; // how many units each time
  form?: Form;
  perDay?: number;
  everyHours?: number;
  everyDays?: number; // 2 = every other day, 7 = weekly
  times: Time[];
  days?: number;
  asNeeded: boolean;
  food?: Food;
}

const any = (parts: string[]) => new RegExp(parts.join("|"), "iu");
const word = (body: string) => `(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`;

const PER_DAY: [number, RegExp][] = [
  [4, any([word("qid|qds"), "four times (?:a|per) day|four times daily|viermal täglich|cuatro veces al día|quatre fois par jour|quattro volte al giorno|quatro vezes (?:ao|por) dia|четыре раза в (?:день|сутки)|दिन में चार बार|أربع مرات|每[日天](?:四|4)次"])],
  [3, any([word("tid|tds"), "three times (?:a|per) day|three times daily|thrice|dreimal täglich|tres veces al día|trois fois par jour|tre volte al giorno|três vezes (?:ao|por) dia|три раза в (?:день|сутки)|трижды в день|दिन में तीन बार|ثلاث مرات|3 مرات|每[日天](?:三|3)次"])],
  [2, any([word("bid|bd"), "twice (?:a|per) day|twice daily|two times (?:a|per) day|zweimal täglich|dos veces al día|deux fois par jour|due volte al giorno|duas vezes (?:ao|por) dia|два раза в (?:день|сутки)|дважды в день|दिन में दो बार|مرتين|مرتان|每[日天](?:两|二|2)次"])],
  [1, any([word("od|qd|daily"), "once (?:a|per) day|once daily|every day|einmal täglich|una vez al día|cada día|une fois par jour|una volta al giorno|uma vez (?:ao|por) dia|(?<!два )(?<!три )(?<!четыре )(?:один )?раз в (?:день|сутки)|दिन में एक बार|مرة (?:واحدة )?(?:يومي|في اليوم)|يومياً|يوميا|ежедневно|每[日天](?:一|1)次"])],
];
const COUNTED = /(\d)\s*(?:x|×|times|mal|veces|fois|volte|vezes|раза?|次|مرات)\s*(?:(?:a|per|al|par|ao|por|в|в\s+)?\s*(?:day|daily|täglich|tag|día|jour|giorno|dia|день|сутки)|يومي|في اليوم|\/\s*(?:d|day))|(?:每[日天]|1日)\s*(\d)\s*次|दिन में (\d) बार/iu;
const HOURS = /(?:(?<![\p{L}])q\s?(\d{1,2})\s?h(?![\p{L}])|every\s+(\d{1,2})\s*(?:hours|hrs|h(?![\p{L}]))|alle\s+(\d{1,2})\s*(?:stunden|std)|cada\s+(\d{1,2})\s*horas|toutes les\s+(\d{1,2})\s*heures|ogni\s+(\d{1,2})\s*ore|de\s+(\d{1,2})\s+em\s+\d{1,2}\s+horas|a cada\s+(\d{1,2})\s*horas|кажды[ех]\s+(\d{1,2})\s*час|हर\s+(\d{1,2})\s*घंटे|كل\s+(\d{1,2})\s*ساع|每\s*(\d{1,2})\s*小时)/iu;
const SCHEMA = /(?<![\d.,-])([0-3½]|0[.,]5|1\/2)\s?-\s?([0-3½]|0[.,]5|1\/2)\s?-\s?([0-3½]|0[.,]5|1\/2)(?:\s?-\s?([0-3½]|0[.,]5|1\/2))?(?![\d.,-])/u;
const WEEKLY = any(["once (?:a|per) week|weekly|once weekly|einmal (?:pro woche|wöchentlich)|una vez (?:a la|por) semana|une fois par semaine|una volta (?:a|alla) settimana|uma vez por semana|раз в неделю|हफ़्ते में एक बार|مرة (?:واحدة )?(?:أسبوعي|في الأسبوع)|أسبوعياً|每周(?:一|1)次"]);
const ALTERNATE = any(["every other day|alternate days|jeden zweiten tag|días alternos|cada dos días|un jour sur deux|a giorni alterni|dias alternados|через день|एक दिन छोड़कर|يوم بعد يوم|隔日"]);
const WHEN: [Time, RegExp][] = [
  ["morning", any([word("qam|mane"), "in the morning|every morning|morgens|por la mañana|cada mañana|le matin|al mattino|la mattina|pela manhã|de manhã|утром|सुबह|صباح|早上|早晨|晨起"])],
  ["noon", any(["at (?:noon|midday|lunch)|mittags|al mediodía|à midi|a mezzogiorno|ao meio-dia|в обед|दोपहर|ظهر|中午"])],
  ["evening", any([word("qpm|vesp"), "in the evening|every evening|abends|por la noche|le soir|la sera|à noite|à tarde|вечером|शाम|مساء|晚上|傍晚"])],
  ["bedtime", any([word("qhs|hs|nocte|on"), "at bedtime|before bed|at night|vor dem schlafen|zur nacht|al acostarse|antes de dormir|au coucher|prima di dormire|prima di coricarsi|ao deitar|перед сном|на ночь|सोते समय|सोने से पहले|قبل النوم|睡前"])],
];
const FOOD: [Food, RegExp][] = [
  ["before", any([word("ac"), "before (?:meals?|food|eating|breakfast)|empty stomach|vor dem (?:essen|frühstück)|nüchtern|antes de (?:las )?comidas?|antes del desayuno|avant (?:les )?repas|à jeun|prima dei pasti|a stomaco vuoto|antes das refeições|em jejum|до еды|натощак|खाने से पहले|खाली पेट|قبل الأكل|قبل الطعام|قبل الإفطار|饭前|餐前|空腹"])],
  ["with", any(["with (?:meals?|food)|zum essen|zu den mahlzeiten|con (?:las )?comidas?|pendant (?:les )?repas|au repas|ai pasti|durante i pasti|com (?:a comida|as refeições|a refeição)|во время еды|खाने के साथ|مع الأكل|مع الطعام|随餐|餐中"])],
  ["after", any([word("pc"), "after (?:meals?|food|eating)|nach dem essen|después de (?:las )?comidas?|después de comer|après (?:les )?repas|dopo (?:i )?pasti|após as refeições|depois das refeições|после еды|खाने के बाद|بعد الأكل|بعد الطعام|饭后|餐后"])],
];
const AS_NEEDED = any([word("prn|sos"), "as needed|if needed|when required|bei bedarf|si es necesario|si precisa|si besoin|en cas de besoin|al bisogno|se necessário|se precisar|при необходимости|по необходимости|ज़रूरत (?:पड़ने )?पर|عند (?:اللزوم|الحاجة)|必要时|需要时"]);
const DAYS: [number, RegExp][] = [
  [1, /(?:for|x|×|für|durante|pendant|per|por|на|в течение|لمدة|共|连服|连续)\s*(\d{1,3})\s*(?:days?|d(?![\p{L}])|tage?n?|días?|jours?|giorni|giorno|dias?|дней|дня|день|أيام|يوم|天|日)/iu],
  [1, /(\d{1,3})\s*(?:दिन(?:ों)? (?:तक|के लिए)|天(?![次]))/u],
  // A bare length, as in "14 дней", but not "every 3 days".
  [1, /(?<!(?:every|each|alle|cada|toutes les|ogni|a cada|каждые|كل|हर)\s{0,2})(?<![\d.,])(\d{1,3})\s*(?:days|tage|días|jours|giorni|dias|дней|дня|أيام|दिन)(?![\p{L}\p{M}])/iu],
  [7, /(?:for|x|×|für|durante|pendant|per|por|на|в течение|لمدة|共|连服|连续)\s*(\d{1,2})\s*(?:weeks?|wochen?|semanas?|semaines?|settiman[ae]|недел[ьиюя]|أسابيع|أسبوع|周|个星期)/iu],
  [30, /(?:for|x|×|für|durante|pendant|per|por|на|в течение|لمدة|共|连服|连续)\s*(\d{1,2})\s*(?:months?|monate?n?|mes(?:es)?|mois|mes[ei]|месяц\p{L}*|أشهر|شهور|شهر|个月)/iu],
];
const FORMS: [Form, RegExp][] = [
  ["capsule", /(\d+(?:[.,]\d+)?|one|two)?\s*(?:caps?(?:ules?)?(?![\p{L}])|kapseln?|cápsulas?|gélules?|capsul[ae]|капсул\p{L}*|कैप्सूल|كبسول\p{L}*|粒胶囊|胶囊)/iu],
  ["tablet", /(\d+(?:[.,]\d+)?|½|one|two|half)?\s*(?:tab(?:let)?s?(?![\p{L}])|tabletten?|comprimidos?|comprimés?|compress[ae]|таблет\p{L}*|गोली|गोलियाँ|टैबलेट|قرص|قرصين|أقراص|片)/iu],
  ["puff", /(\d+)?\s*(?:puffs?|inhalations?|hub|hübe|inhalaciones?|bouffées?|inalazion[ei]|inalações|вдох\p{L}*|पफ़?|بخ\p{L}*|吸|喷)/iu],
  ["drop", /(\d+)?\s*(?:drops?|gtt|tropfen|gotas?|gouttes?|gocc[ei]|кап(?:ель|ли|ля)|बूँद|قطر\p{L}*|滴)/iu],
  ["sachet", /(\d+)?\s*(?:sachets?|beutel|sobres?|bustin[ae]|sachê|пакетик\p{L}*|पाउच|كيس|أكياس|袋)/iu],
  ["suppository", /(\d+)?\s*(?:suppositor\p{L}*|zäpfchen|supositorio?s?|suppositoires?|supposte|свеч\p{L}*|لبوس|栓)/iu],
  ["injection", /(\d+)?\s*(?:amp(?:oule)?s?(?![\p{L}])|vials?|injections?|ampullen?|inyecci\p{L}+|iniezion\p{L}+|инъекци\p{L}*|इंजेक्शन|حقن\p{L}*|أمبول\p{L}*|注射)/iu],
  ["unit", /(\d+(?:[.,]\d+)?)\s*(?:units?|iu|i\.u\.|einheiten|unidades|unités|unità|ед\.?|यूनिट|وحد\p{L}+|单位)/iu],
  ["ml", /(\d+(?:[.,]\d+)?)\s*(?:ml|مل|мл|毫升)(?![\p{L}/])/iu],
];
const STRENGTH = /(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|μg|g|مجم|مج|ملجم|ملغ|мг|мкг|г|毫克|微克|克)(?:\s?\/\s?\d*\s?(?:ml|مل|мл))?(?![\p{L}])/iu;
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, half: 0.5, "½": 0.5 };
const IN_GRAMS = new Set(["g", "г", "克"]);
const IN_MICRO = new Set(["mcg", "µg", "μg", "мкг", "微克"]);
const share = (text: string) => (text === "½" || text === "1/2" ? 0.5 : Number(text.replace(",", ".")));

export function readLine(line: string): Medicine | null {
  const text = plainDigits(line).replace(/^[\s\-•*–·]+|^\d{1,2}[.)]\s+/u, "").trim();
  if (!text) return null;
  const drugs = drugsIn(text);
  const medicine: Medicine = { line: line.trim(), name: "", drugs, times: [], asNeeded: AS_NEEDED.test(text) };

  const strength = STRENGTH.exec(text);
  if (strength) {
    const [written, value, unit] = strength as unknown as [string, string, string];
    medicine.strength = written;
    const n = share(value);
    medicine.milligrams = IN_GRAMS.has(unit.toLowerCase()) ? n * 1000 : IN_MICRO.has(unit.toLowerCase()) ? n / 1000 : n;
  }
  for (const [form, pattern] of FORMS) {
    const found = pattern.exec(text);
    if (!found) continue;
    medicine.form = form;
    const amount = found[1]?.toLowerCase();
    if (amount) medicine.amount = NUMBER_WORDS[amount] ?? share(amount);
    break;
  }

  const hours = HOURS.exec(text);
  const counted = COUNTED.exec(text);
  const schema = SCHEMA.exec(text);
  if (hours) {
    medicine.everyHours = Number(hours.slice(1).find(Boolean));
    medicine.perDay = medicine.everyHours > 0 && medicine.everyHours <= 24 ? Math.floor(24 / medicine.everyHours) : undefined;
  } else if (schema) {
    // "1-0-1": morning, noon, evening and, when there is a fourth, at bedtime.
    const doses = schema.slice(1, 5).map((d) => (d ? share(d) : 0));
    medicine.times = (["morning", "noon", "evening", "bedtime"] as const).filter((_, i) => doses[i]! > 0);
    medicine.perDay = medicine.times.length;
    medicine.amount ??= doses.find((d) => d > 0);
  } else if (WEEKLY.test(text)) medicine.everyDays = 7;
  else if (ALTERNATE.test(text)) medicine.everyDays = 2;
  else if (counted) medicine.perDay = Number(counted.slice(1).find(Boolean));
  else medicine.perDay = PER_DAY.find(([, pattern]) => pattern.test(text))?.[0];

  if (!medicine.times.length) medicine.times = WHEN.filter(([, pattern]) => pattern.test(text)).map(([time]) => time);
  if (medicine.times.length && !medicine.perDay && !medicine.everyDays) medicine.perDay = medicine.times.length;
  medicine.food = FOOD.find(([, pattern]) => pattern.test(text))?.[0];
  for (const [each, pattern] of DAYS) {
    const found = pattern.exec(text);
    if (found) {
      medicine.days = Number(found[1]) * each;
      break;
    }
  }

  // A medicine line names a known medicine with something about taking it, or states a dose and a timing.
  const taking = medicine.perDay || medicine.everyDays || medicine.times.length || medicine.asNeeded;
  if (!(drugs.length && (taking || medicine.strength || medicine.form)) && !(taking && (medicine.strength || medicine.form))) return null;
  const before = text.slice(0, strength?.index ?? text.length).split(/[,:;(]| {2,}|\d/u)[0]!.trim();
  medicine.name = drugs.length ? drugs.map((d) => d.written).join(" + ") : before || text;
  return medicine;
}

/** The times of day a dose falls on, for the daily table. */
export function slots(medicine: Medicine): Time[] {
  if (medicine.times.length) return medicine.times;
  if (medicine.asNeeded || medicine.everyDays || !medicine.perDay) return [];
  const usual: Record<number, Time[]> = { 1: ["morning"], 2: ["morning", "evening"], 3: ["morning", "noon", "evening"], 4: ["morning", "noon", "evening", "bedtime"] };
  return usual[medicine.perDay] ?? [];
}
