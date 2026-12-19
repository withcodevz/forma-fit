import { test } from "node:test";
import assert from "node:assert/strict";
import {
  schema,
  stats,
  trend,
  report,
  next,
  week,
  checkIn,
  reminders,
  shift,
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

import { calendar } from "./src/calendar.ts";
const log = (...dates: string[]): DB => ({
  ...db,
  entries: dates.map((date, i) => ({ ...w, id: String(i), date })),
});
test("Четверг пропущен, пятница и воскресенье доступны", () => {
  const data = log("2026-04-07");
  assert.deepEqual(week(data, "2026-04-10").upcoming, [
    "2026-04-10",
    "2026-04-12",
  ]);
  assert.deepEqual(next(data, "2026-04-11"), { date: "2026-04-11", plan: "Б" });
  assert.deepEqual(
    week({ ...data, skipped: ["2026-04-09"] }, "2026-04-09").upcoming,
    ["2026-04-10", "2026-04-12"],
  );
  assert.deepEqual(week(data, "2026-04-09").upcoming, [
    "2026-04-09",
    "2026-04-11",
  ]);
});
test("Дни недели, перенос со вторника и смена года", () => {
  assert.deepEqual(week(log(), "2026-04-08").upcoming, [
    "2026-04-08",
    "2026-04-10",
    "2026-04-12",
  ]);
  assert.deepEqual(week(log("2026-04-08"), "2026-04-09").upcoming, [
    "2026-04-10",
    "2026-04-12",
  ]);
  assert.equal(next(log("2026-04-12"), "2026-04-13").date, "2026-04-14");
  assert.equal(week(log(), "2027-01-01").start, "2026-12-28");
});
test("Нет двойного зачёта, четвёртой тренировки и смены А/Б от своей", () => {
  const data = log("2026-04-06", "2026-04-06", "2026-04-08", "2026-04-10");
  data.entries[3] = { ...w, plan: "Своя", id: "3", date: "2026-04-10" };
  assert.equal(week(data, "2026-04-11").done.size, 3);
  assert.deepEqual(next(data, "2026-04-11"), { plan: "Б", date: "2026-04-14" });
  assert.equal(week(data, "2026-04-07").done.size, 1);
});
test("Во всех вариантах переносов соблюдаются интервалы и лимит", () => {
  const start = "2026-04-06";
  for (let n = 0; n < 128; n++) {
    const data = log(
      ...Array.from({ length: 7 }, (_, i) => shift(start, i)).filter(
        (_, i) => n & (1 << i),
      ),
    );
    for (let day = 0; day < 7; day++) {
      const today = shift(start, day),
        result = week(data, today);
      assert.ok(result.upcoming.length <= Math.max(3 - result.done.size, 0));
      let last = result.lastDay;
      for (const d of result.upcoming) {
        assert.ok(d >= today && d <= result.dates[6]);
        if (last) assert.ok(d >= shift(last, 2));
        last = d;
      }
    }
  }
});
test("Отчёт, перенос на завтра, ручная отправка и смена недели", () => {
  const data = log("2026-04-07", "2026-04-09", "2026-04-11");
  assert.equal(checkIn(log(), "2026-04-12").due, false);
  assert.equal(checkIn(data, "2026-04-10").due, false);
  assert.equal(checkIn(data, "2026-04-11").due, true);
  assert.equal(checkIn(db, "2026-04-12").due, true);
  const later = { ...db, remindAfter: "2026-04-13" };
  assert.equal(checkIn(later, "2026-04-12").due, false);
  const overdue = checkIn(later, "2026-04-13");
  assert.ok(overdue.due);
  assert.equal(overdue.from, "2026-04-06");
  assert.equal(overdue.until, "2026-04-12");
  const sent = schema.parse({ ...data, sentWeek: overdue.end });
  assert.equal(checkIn(sent, "2026-04-13").due, false);
  assert.equal(checkIn(sent, "2026-04-12").sent, true);
});
test("Отчёт ограничен выбранными датами и видит базу сравнения", () => {
  const data = schema.parse({
    ...db,
    entries: [
      w,
      ...[1, 2, 3, 7, 8, 9].map((n) => ({
        id: String(n),
        date: "2026-04-0" + n,
        kind: "day",
        context: "Утром натощак",
        values: { weight: 60 + n },
        note: n < 4 ? "раньше" : "сейчас",
      })),
    ],
  });
  const body = report(data, "2026-04-06", "2026-04-12");
  assert.match(body, /к предыдущей неделе \+6 кг/);
  assert.ok(body.includes("сейчас") && !body.includes("раньше"));
  assert.equal(reminders(data, "2026-04-09").needsWeight, false);
  assert.equal(reminders(data, "2026-04-09").measurements.length, 3);
});
test("Календарь хранит только время и обычное расписание", () => {
  const now = new Date("2026-04-07T20:00");
  const file = calendar("19:00", "20:00", now);
  assert.ok(
    file.includes("DTSTART:20260409T190000") &&
      file.includes("DTSTART:20260412T200000"),
  );
  assert.equal(file.split("BEGIN:VALARM").length, 3);
  assert.ok(!calendar("", "20:00", now).includes("TU,TH,SA"));
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
  assert.throws(() => calendar("29:00", "", now));
});
