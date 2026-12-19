import { dateStr, shift, monday } from "./data.ts";

// Floating local times keep reminders at the same hour when the clock changes.
export function calendar(training: string, review: string, now = new Date()) {
  const today = dateStr(now);
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Forma//Weekly plan//RU",
    "CALSCALE:GREGORIAN",
  ];
  function event(
    id: string,
    title: string,
    time: string,
    days: number[],
    rule: string,
  ) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error("Проверь время");
    const mondayDate = monday(today);
    const date =
      days
        .map((i) => shift(mondayDate, i))
        .find((d) => new Date(d + "T" + time) >= now) ??
      shift(mondayDate, days[0] + 7);
    lines.push(
      "BEGIN:VEVENT",
      "UID:forma-" + id + "@withcodevz.github.io",
      "DTSTAMP:" + stamp,
      "DTSTART:" +
        date.replaceAll("-", "") +
        "T" +
        time.replace(":", "") +
        "00",
      "DURATION:PT10M",
      "RRULE:FREQ=WEEKLY;BYDAY=" + rule,
      "TRANSP:TRANSPARENT",
      "SUMMARY:" + title,
      "URL:https://withcodevz.github.io/forma-fit/",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:PT0S",
      "DESCRIPTION:" + title,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  if (training)
    event(
      "gym",
      "Forma · Проверь план тренировки",
      training,
      [1, 3, 5],
      "TU,TH,SA",
    );
  if (review)
    event("report", "Forma · Отчёт в чат за неделю", review, [6], "SU");
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}
