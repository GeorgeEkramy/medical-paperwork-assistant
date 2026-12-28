/**
 * Sort a discharge paper into medicines, warning signs, appointments and the rest. A line that
 * fits none is listed as not explained, so that nothing is silently dropped.
 */
import { plainDigits } from "../deid/rules";
import { concerns, type Concern } from "./safety";
import { termsIn } from "./glossary";
import { readLine, slots, type Medicine, type Time } from "./medicines";

export interface Appointment {
  line: string;
  inDays?: number;
}

export interface Explained {
  medicines: Medicine[];
  concerns: Concern[];
  warnings: string[];
  appointments: Appointment[];
  terms: { term: string; meaning: string }[];
  unexplained: string[];
}

const WARNING = /return if|come back if|go to (?:the )?(?:er|emergency)|seek (?:urgent |immediate )?(?:medical )?(?:help|care|attention)|call (?:your )?(?:doctor|911|999|112|123) if|if you (?:have|develop|notice)|warning signs?|bei .{0,60}(?:sofort|arzt|notaufnahme)|wiedervorstellung bei|vuelva si|acuda (?:a|al) (?:urgencias|médico) si|revenez si|consultez (?:en cas|si)|torni se|si rechi .{0,30}se|retorne se|procure .{0,30}se|обратитесь|при (?:появлении|повышении)|दोबारा आएँ|तुरंत|अगर .{0,60}(?:आएँ|दिखाएँ)|راجع|ارجع|توجه (?:إلى|فور)|عد (?:فوراً|إذا)|如出现|如有.{0,30}(?:就诊|返院|复诊)|立即就(?:诊|医)/iu;
const APPOINTMENT = /follow[\s-]?up|f\/u(?![\p{L}])|review (?:in|with|at)|appointment|clinic (?:in|on)|see (?:your |the )?(?:doctor|gp)|kontrolle|wiedervorstellung|termin|revisión|control en|cita|rendez-vous|suivi|contrôle|controllo|visita|retorno|consulta|повторный приём|контроль|явка|फ़ॉलो|दिखाएँ|متابعة|مراجعة|إعادة الكشف|复诊|随访|复查/iu;
const IN = /(?:in|after|nach|in|en|dans|tra|fra|em|через|بعد|后)?\s*(\d{1,3}|one|two|three|a|أسبوعين|两)\s*(?:के )?(days?|tagen?|días?|jours?|giorni|dias?|дн\p{L}*|день|दिन(?:ों)?|أيام|يوم|天|日|weeks?|wochen?|semanas?|semaines?|settiman[ae]|недел\p{L}*|हफ़्त\p{L}*|सप्ताह|أسابيع|أسبوع|周|星期|months?|monate?n?|mes(?:es)?|mois|mes[ei]|месяц\p{L}*|महीन\p{L}*|أشهر|شهر|个月)/iu;
const WEEK = /^(week|woche|semana|semaine|settiman|недел|हफ़्त|सप्ताह|أسابيع|أسبوع|周|星期)/iu;
const MONTH = /^(month|monat|mes$|meses$|mois|mese|mesi|месяц|महीन|أشهر|شهر|个月)/iu;
const COUNT: Record<string, number> = { one: 1, a: 1, two: 2, three: 3, "两": 2 };
const HEADING = /^[^.]{0,40}[:：]$/u;

function dueIn(line: string): number | undefined {
  const text = plainDigits(line);
  if (/أسبوعين/u.test(text)) return 14;
  const found = IN.exec(text);
  if (!found) return undefined;
  const count = COUNT[found[1]!.toLowerCase()] ?? Number(found[1]);
  if (!count) return undefined;
  const unit = found[2]!.toLowerCase();
  return count * (WEEK.test(unit) ? 7 : MONTH.test(unit) ? 30 : 1);
}

export function explain(text: string): Explained {
  const out: Explained = { medicines: [], concerns: [], warnings: [], appointments: [], terms: termsIn(text), unexplained: [] };
  for (const raw of text.split(/\n|(?<=[.。!?؟])\s+(?=[\p{Lu}\p{Lo}])/u)) {
    const line = raw.trim();
    if (!line || HEADING.test(line)) continue;
    if (WARNING.test(line)) out.warnings.push(line);
    else {
      const medicine = readLine(line);
      if (medicine) out.medicines.push(medicine);
      else if (APPOINTMENT.test(line)) out.appointments.push({ line, inDays: dueIn(line) });
      else if (!termsIn(line).length) out.unexplained.push(line);
    }
  }
  out.concerns = concerns(out.medicines);
  return out;
}

export const CLOCK: Record<Time, number> = { morning: 8, noon: 14, evening: 20, bedtime: 22 };

const escapeIcs = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
const two = (n: number) => String(n).padStart(2, "0");
const day = (date: Date) => `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;

/** A calendar file: one repeating event per medicine and time, one per appointment. */
export function calendar(found: Explained, start: Date, names: { take: (name: string) => string; visit: string }): string {
  const events: string[][] = [];
  for (const medicine of found.medicines) {
    for (const time of slots(medicine)) {
      events.push([
        `DTSTART:${day(start)}T${two(CLOCK[time])}0000`,
        "DURATION:PT15M",
        `RRULE:FREQ=DAILY;COUNT=${Math.min(medicine.days ?? 30, 365)}`,
        `SUMMARY:${escapeIcs(names.take(`${medicine.name} ${medicine.strength ?? ""}`.trim()))}`,
        `DESCRIPTION:${escapeIcs(medicine.line)}`,
        "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${escapeIcs(medicine.name)}`, "END:VALARM",
      ]);
    }
  }
  for (const appointment of found.appointments) {
    if (appointment.inDays === undefined) continue;
    const when = new Date(start);
    when.setDate(when.getDate() + appointment.inDays);
    events.push([`DTSTART;VALUE=DATE:${day(when)}`, `SUMMARY:${escapeIcs(names.visit)}`, `DESCRIPTION:${escapeIcs(appointment.line)}`]);
  }
  const stamp = `${day(new Date())}T000000Z`;
  const body = events.flatMap((lines, i) => ["BEGIN:VEVENT", `UID:${stamp}-${i}@plainchart`, `DTSTAMP:${stamp}`, ...lines, "END:VEVENT"]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PlainChart//EN", ...body, "END:VCALENDAR", ""].join("\r\n");
}
