import { dateStr, shift, template, type DB } from "./data.ts";
// Fictional preview. No preview entries are copied into a new diary.
export function example(): DB {
  const today = dateStr();
  const db: DB = { version: 1, goal: 85, calories: 3000, entries: [] };
  const weights = [
    76.4, 76.65, 76.5, 76.94, 77, 77.35, 77.23, 77.1, 77.6, 77.72, 77.36, 77.6,
    77.9, 77.72, 78.12, 78.25, 78.03, 77.8, 78.1, 78.26, 78.5, 78.37, 78.66,
    78.58, 78.85, 78.62, 78.4, 78.9, 79, 79.25,
  ];
  weights.forEach((weight, i) => {
    const date = shift(today, i - 29);
    db.entries.unshift({
      id: "day" + i,
      kind: "day",
      date,
      context: "Утром натощак",
      note: "",
      values: {
        weight,
        ...(i % 7 === 1
          ? { waist: 81 + i * 0.02, arm: 34 + i * 0.05, chest: 99 + i * 0.07 }
          : {}),
        kcal: i === 29 ? 2180 : 2600 + (i % 5) * 90,
        protein: 130 + (i % 4) * 4,
        fat: 62 + (i % 5) * 2,
        carbs: 250 + (i % 5) * 7,
      },
    });
  });
  for (let j = 0; j < 10; j++) {
    const plan = j % 2 ? "Б" : "А";
    const date = shift(today, -28 + 3 * j);
    const items = template(db, plan).map((item, k) => ({
      ...item,
      load: [7, 9, 11, 6, 8, 12, 8, 6][k],
      reps: Array.from(
        { length: Number(item.goal[0]) },
        (_, m) => (k === 3 ? 15 : 9) + Math.floor(j / 3) - m + (k % 2),
      ),
    }));
    db.entries.unshift({
      kind: "gym",
      plan,
      date,
      id: "gym" + j,
      note: "",
      minutes: 68 + (j % 4),
      items,
      shoulder: "",
    });
  }
  return db;
}
