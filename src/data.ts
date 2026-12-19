import { z } from "zod";
import { inflateSync, strFromU8 } from "fflate";
const value = z.number().min(0).max(100000);
const text = z.string().max(4000);
export const contexts = [
  "Утром натощак",
  "После тренировки",
  "Другое",
] as const;
export const measures = {
  weight: "Вес",
  waist: "Талия",
  chest: "Грудь",
  arm: "Бицепс",
  hips: "Бёдра",
  shoulders: "Плечи",
};
export const food = {
  kcal: "Калории",
  protein: "Белки",
  fat: "Жиры",
  carbs: "Углеводы",
  water: "Вода",
  sleep: "Сон",
};
export const metrics = { ...measures, ...food };
export type Metric = keyof typeof metrics;
export const keys = Object.keys(metrics) as Metric[];
export const unit = (k: Metric) =>
  k === "weight"
    ? "кг"
    : k === "kcal"
      ? "ккал"
      : k === "water"
        ? "мл"
        : k === "sleep"
          ? "ч"
          : k in measures
            ? "см"
            : "г";
const base = {
  id: z.string().min(1).max(100),
  date: z.iso.date(),
  note: text.default(""),
};
const daily = z.object({
  ...base,
  kind: z.literal("day"),
  context: z.enum(contexts).default("Другое"),
  approx: z.boolean().optional(),
  creatine: z.boolean().optional(),
  values: z.partialRecord(z.enum(keys), value),
});
const exercise = z.object({
  name: text,
  load: value.optional(),
  unit: z.enum(["кг", "пл.", "свой вес"]),
  reps: z.array(value.int().positive()).max(50),
  rir: text.default(""),
  goal: text.default(""),
});
const workout = z.object({
  ...base,
  kind: z.literal("gym"),
  plan: z.enum(["А", "Б", "Своя"]),
  minutes: value.optional(),
  shoulder: text.default(""),
  items: z.array(exercise).max(100),
});
const entry = z.discriminatedUnion("kind", [daily, workout]);
export const schema = z
  .object({
    version: z.literal(1),
    goal: value.positive(),
    defaults: z.record(z.string(), value).optional(),
    height: value.optional(),
    calories: value.positive().optional(),
    skipped: z.array(z.iso.date()).max(20000).optional(),
    sentWeek: z.iso.date().optional(),
    remindAfter: z.iso.date().optional(),
    entries: z.array(entry).max(20000),
  })
  .refine(
    (db) => new Set(db.entries.map((e) => e.id)).size === db.entries.length,
  );
export type Day = z.infer<typeof daily>;
export type Workout = z.infer<typeof workout>;
export type Entry = Day | Workout;
export type DB = z.infer<typeof schema>;
export type Exercise = Workout["items"][number];
export type Plan = Workout["plan"];
export const empty: DB = { version: 1, goal: 80, entries: [] };
export const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
export const sign = (n: number) => (n > 0 ? "+" : "") + fmt(n);
export const dateStr = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const shift = (date: string, n: number) => {
  const d = new Date(date + "T12:00");
  d.setDate(d.getDate() + n);
  return dateStr(d);
};
export const pretty = (date: string, full = false) =>
  new Date(date + "T12:00")
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: full ? "long" : "short",
    })
    .replace(".", "");
export const label = (e: Entry) =>
  e.kind === "day" && e.approx ? "≈ " + pretty(e.date) : pretty(e.date);
export const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
export const mean = (ns: number[]) =>
  ns.length ? sum(ns) / ns.length : undefined;
export const recent = (db: DB) =>
  db.entries.slice().sort((a, b) => b.date.localeCompare(a.date));
export const gyms = (db: DB) => recent(db).filter((e) => e.kind === "gym");
export const days = (db: DB) => recent(db).filter((e) => e.kind === "day");
export const stats = (w: Workout) => {
  const all = w.items.flatMap((i) => i.reps);
  return {
    sets: all.length,
    reps: sum(all),
    done: w.items.filter((i) => i.reps.length).length,
  };
};
export const loadLabel = (i: Exercise) =>
  i.unit === "свой вес"
    ? i.unit
    : i.load === undefined
      ? "—"
      : fmt(i.load) + " " + i.unit;
export const dayNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export function monday(date: string) {
  return shift(date, -((new Date(date + "T12:00").getDay() + 6) % 7));
}
export function week(db: DB, today = dateStr()) {
  const start = monday(today);
  const dates = dayNames.map((_, i) => shift(start, i));
  const history = gyms(db).filter(
    (w) => w.date <= today && w.items.some((i) => i.reps.length),
  );
  const done = new Set(
    history.filter((w) => w.date >= start).map((w) => w.date),
  );
  const last = history.find((w) => w.plan !== "Своя");
  const plan = last?.plan === "А" ? "Б" : "А";
  const standard = [dates[1], dates[3], dates[5]];
  const skipped = dates.filter(
    (d) => d <= today && db.skipped?.includes(d) && !done.has(d),
  );
  // Try the usual dates first. Shift sessions only if that gives an extra
  // training day, always leaving a free day between sessions.
  const available = dates.filter(
    (d) =>
      d >= today &&
      !skipped.includes(d) &&
      (!history.length || d >= shift(history[0].date, 2)),
  );
  const remaining = Math.max(0, 3 - done.size);
  let upcoming: string[] = [];
  let score = -1;
  function choose(candidate: string[], offset: number) {
    const value =
      candidate.length * 10 +
      candidate.filter((d) => standard.includes(d)).length;
    if (value > score) {
      upcoming = candidate;
      score = value;
    }
    if (candidate.length === remaining) return;
    for (let i = offset; i < available.length; i++) {
      if (!candidate.length || available[i] >= shift(candidate.at(-1)!, 2))
        choose([...candidate, available[i]], i + 1);
    }
  }
  choose([], 0);
  const nextDate = upcoming[0] ?? shift(start, 8);
  return {
    start,
    dates,
    done,
    skipped,
    standard,
    upcoming,
    plan,
    nextDate,
    lastDay: history[0]?.date,
  } as const;
}
export function next(db: DB, today = dateStr()) {
  const w = week(db, today);
  return { date: w.nextDate, plan: w.plan };
}
export function checkIn(db: DB, today = dateStr()) {
  const w = week(db, today);
  const sunday = w.dates[6];
  const ready = w.done.size >= 3 || today === sunday;
  const previous = shift(sunday, -7);
  const hasData = (end: string) =>
    db.entries.some((e) => e.date >= shift(end, -6) && e.date <= end) ||
    db.skipped?.some((d) => d >= shift(end, -6) && d <= end);
  const pending = [...(ready ? [sunday] : []), previous].find(
    (end) => end > (db.sentWeek ?? "") && hasData(end),
  );
  const end = pending ?? sunday;
  const from = shift(end, -6);
  const until = today < end ? today : end;
  const sent = db.sentWeek === end;
  const due = !!pending && !(db.remindAfter && db.remindAfter > today);
  return {
    from,
    until,
    end,
    sent,
    due,
    pending: !!pending,
    nextSunday: sent ? shift(sunday, 7) : sunday,
  };
}
export function reminders(db: DB, today = dateStr()) {
  const all = days(db).filter((d) => d.date <= today && !d.approx);
  const measurements = (["waist", "arm", "chest"] as const).filter(
    (k) =>
      !all.some((d) => d.values[k] !== undefined && d.date > shift(today, -14)),
  );
  const morning = trend(db, today).a.n;
  return {
    measurements,
    morning,
    needsWeight:
      morning < 3 &&
      !all.some(
        (d) =>
          d.date === today &&
          d.context === contexts[0] &&
          d.values.weight !== undefined,
      ),
    needsFood: !all.some(
      (d) => d.date === today && d.values.kcal !== undefined,
    ),
  };
}
type Template = [string, number, string, Exercise["unit"]];
const plans: Record<Plan, Template[]> = {
  А: [
    ["Бабочка", 3, "12", "пл."],
    ["Вертикальная тяга", 3, "10", "пл."],
    ["Горизонтальная тяга", 2, "12", "пл."],
    ["Махи", 3, "15–20", "кг"],
    ["EZ-штанга", 3, "10–12", "кг"],
    ["Трицепс на блоке", 3, "12", "пл."],
    ["Разгибание ног", 3, "12–15", "пл."],
  ],
  Б: [
    ["Горизонтальная тяга", 3, "12", "пл."],
    ["Бабочка", 3, "12", "пл."],
    ["Вертикальная тяга", 2, "10", "пл."],
    ["Махи", 3, "18–20", "кг"],
    ["Обратная бабочка", 2, "12", "пл."],
    ["Молотки", 3, "12", "кг"],
    ["Трицепс", 3, "12", "пл."],
    ["Сгибание ног", 2, "10–15", "пл."],
  ],
  Своя: [["", 3, "", "кг"]],
};
export function template(db: DB, p: Plan) {
  const history = gyms(db).flatMap((w) => w.items);
  return plans[p].map(([name, count, goal, unit]) => {
    const prev = history.find((i) => i.name === name && i.reps.length);
    return {
      name,
      unit: prev?.unit ?? unit,
      load: prev?.load ?? db.defaults?.[name],
      reps: [] as number[],
      goal: goal ? count + " × " + goal : "",
      rir: "",
    };
  });
}
export function trend(db: DB, today = dateStr()) {
  const mornings = days(db).filter(
    (d) =>
      d.context === contexts[0] && d.values.weight !== undefined && !d.approx,
  );
  function period(end: string) {
    const seen = new Map<string, number>();
    for (const d of mornings)
      if (d.date <= end && d.date >= shift(end, -6) && !seen.has(d.date))
        seen.set(d.date, d.values.weight!);
    return { avg: mean([...seen.values()]), n: seen.size };
  }
  const a = period(today),
    b = period(shift(today, -7));
  return { a, b, change: a.n >= 3 && b.n >= 3 ? a.avg! - b.avg! : undefined };
}
export function strength(db: DB, w: Workout, i: Exercise) {
  const prev = gyms(db)
    .filter((x) => x.date < w.date && x.plan === w.plan)
    .flatMap((x) => x.items)
    .find(
      (x) =>
        x.name === i.name &&
        x.unit === i.unit &&
        x.load === i.load &&
        x.reps.length === i.reps.length,
    );
  if (
    !prev ||
    !i.reps.length ||
    (i.load === undefined && i.unit !== "свой вес")
  )
    return;
  return sum(i.reps) - sum(prev.reps);
}
export function report(db: DB, from?: string, until = dateStr()) {
  const t = trend(db, until);
  const inRange = (date: string) => date <= until && (!from || date >= from);
  const entries = recent(db).filter((e) => inRange(e.date));
  const sessions = gyms(db).filter((w) => inRange(w.date));
  const count = new Set(sessions.map((w) => w.date)).size;
  const future = next(db);
  const skipped =
    db.skipped?.filter(
      (d) => inRange(d) && !sessions.some((w) => w.date === d),
    ) ?? [];
  const weekly = from === monday(until);

  const lines = [
    "Дневник набора массы • " + dateStr(),
    "Цель " +
      fmt(db.goal) +
      " кг" +
      (db.height ? " · рост " + db.height + " см" : "") +
      (db.calories ? " · цель " + db.calories + " ккал/день" : ""),
  ];
  lines.push(
    "Период — " + (from ?? "начало дневника") + " — " + until,
    "График — Вт, Чт, Сб. Цель — 3 дня в неделю. Записано дней с тренировками — " +
      count +
      (weekly ? " из 3" : "") +
      ".",
    "Подходов — " +
      sum(sessions.map((w) => stats(w).sets)) +
      ", повторений — " +
      sum(sessions.map((w) => stats(w).reps)) +
      ".",
    "Следующая по текущему плану — " + future.plan + " (" + future.date + ").",
  );
  if (skipped.length)
    lines.push(
      "Отмеченные пропуски — " +
        skipped.join(", ") +
        ". Переносы учтены по факту.",
    );
  if (weekly && count < 3)
    lines.push(
      "До цели по записям не хватает дней — " +
        (3 - count) +
        ". Без записи посещение неизвестно.",
    );
  if (t.a.n)
    lines.push(
      "Утренний вес за 7 дней по " +
        until +
        " в среднем " +
        fmt(t.a.avg!) +
        " кг (" +
        t.a.n +
        " дн.)" +
        (t.change !== undefined
          ? " · к предыдущей неделе " + sign(t.change) + " кг"
          : ""),
    );
  for (const e of entries.reverse()) {
    lines.push("", (e.kind === "day" && e.approx ? "≈ " : "") + e.date);
    if (e.kind === "day") {
      lines.push(
        keys
          .filter((k) => e.values[k] !== undefined)
          .map(
            (k) =>
              metrics[k] +
              " " +
              fmt(e.values[k]!) +
              " " +
              unit(k) +
              (k === "weight" ? " (" + e.context + ")" : ""),
          )
          .join(" · "),
      );
      if (e.creatine !== undefined)
        lines.push("Креатин " + (e.creatine ? "да" : "нет"));
    } else {
      const s = stats(e);
      lines.push(
        "Тренировка " +
          e.plan +
          (e.minutes ? " · " + e.minutes + " мин" : "") +
          " · подходов " +
          s.sets +
          " · повторений " +
          s.reps,
      );
      for (const i of e.items)
        lines.push(
          "- " +
            i.name +
            " · " +
            (i.reps.length
              ? loadLabel(i) +
                " · " +
                i.reps.join("/") +
                (i.rir ? " · запас " + i.rir : "")
              : "пропуск") +
            (i.goal ? " · цель " + i.goal : ""),
        );
      if (e.shoulder) lines.push("Плечо — " + e.shoulder);
    }
    if (e.note) lines.push(e.note);
  }
  return lines
    .concat(
      "",
      "Оцени динамику с учётом условий замеров и фактического графика. Предложи цели на следующую тренировку и план недели без удвоения нагрузки.",
    )
    .join("\n");
}
export function decode(code: string) {
  const raw = code.trim().split("#import=").at(-1)!;
  if (raw.length > 10000) throw Error();
  const bin = atob(raw.replaceAll("-", "+").replaceAll("_", "/"));
  return schema.parse(
    JSON.parse(
      strFromU8(
        inflateSync(
          Uint8Array.from(bin, (c) => c.charCodeAt(0)),
          { out: new Uint8Array(100000) },
        ),
      ),
    ),
  );
}
