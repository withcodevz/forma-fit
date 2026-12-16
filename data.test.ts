import { test } from "node:test";
import assert from "node:assert/strict";
import {
  schema,
  stats,
  trend,
  report,
  next,
  strength,
  template,
  type DB,
  type Workout,
} from "./src/data.ts";
const w: Workout = {
  id: "a",
  kind: "gym",
  plan: "А",
  date: "2026-04-07",
  items: [
    {
      name: "Тяга",
      load: 3,
      unit: "пл.",
      reps: [8, 9],
      goal: "2 × 10",
      rir: "1",
    },
    { name: "Махи", unit: "кг", reps: [], goal: "", rir: "" },
  ],
  note: "",
  shoulder: "",
};
const db: DB = { goal: 85, version: 1, entries: [w] };
test("пропуски не учитываются", () => {
  assert.deepEqual(stats(w), { sets: 2, reps: 17, done: 1 });
  assert.match(report(db), /пропуск/);
});
test("график и чередование", () => {
  assert.deepEqual(next(db, w.date), { plan: "Б", date: "2026-04-09" });
  assert.equal(template(db, "А").length, 7);
});
test("сравнение при равной нагрузке", () => {
  const current = { ...w, date: "2026-04-09" },
    item = { ...w.items[0], reps: [9, 10] };
  assert.equal(strength(db, current, item), 2);
  assert.equal(strength(db, current, { ...item, unit: "кг" }), undefined);
  assert.equal(strength(db, current, { ...item, reps: [15] }), undefined);
});
test("средние по утрам, разные дни и минимум три замера", () => {
  const data = schema.parse({
    ...db,
    entries: [10, 11, 12, 17, 18, 19, 20].map((day) => ({
      id: String(day),
      kind: "day",
      date: "2026-04-" + day,
      context: day === 20 ? "После тренировки" : "Утром натощак",
      values: { weight: day + 50 },
    })),
  });
  assert.equal(trend(data, "2026-04-20").change, 7);
  data.entries.shift();
  assert.equal(trend(data, "2026-04-20").change, undefined);
});
test("проверка копии", () => {
  assert.equal(schema.safeParse({ ...db, entries: [w, w] }).success, false);
  assert.equal(schema.safeParse({ ...db, goal: -1 }).success, false);
});
