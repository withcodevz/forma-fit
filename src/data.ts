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
export function next(db: DB, today = dateStr()) {
  const last = gyms(db).find((w) => w.plan !== "Своя");
  let date = today;
  while (
    ![2, 4, 6].includes(new Date(date + "T12:00").getDay()) ||
    gyms(db).some((w) => w.date === date)
  )
    date = shift(date, 1);
  return { date, plan: last?.plan === "А" ? "Б" : "А" } as const;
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
export function report(db: DB) {
  const t = trend(db);
  const lines = [
    "Дневник набора массы • " + dateStr(),
    "Цель " +
      fmt(db.goal) +
      " кг" +
      (db.height ? " · рост " + db.height + " см" : "") +
      (db.calories ? " · цель " + db.calories + " ккал/день" : ""),
  ];
  if (t.a.n)
    lines.push(
      "Утренний вес за 7 дней в среднем " +
        fmt(t.a.avg!) +
        " кг (" +
        t.a.n +
        " дн.)" +
        (t.change !== undefined
          ? " · к предыдущей неделе " + sign(t.change) + " кг"
          : ""),
    );
  for (const e of recent(db).reverse()) {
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
      "Оцени динамику с учётом условий замеров и предложи цели на следующую тренировку.",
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
