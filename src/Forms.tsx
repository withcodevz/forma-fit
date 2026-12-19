import { useState, useEffect, type FormEvent } from "react";
import {
  Plus,
  Trash2,
  Check,
  ChevronDown,
  Clipboard,
  Download,
  Share,
  Upload,
  FileJson,
} from "lucide-react";
import {
  contexts,
  dateStr,
  checkIn,
  pretty,
  days,
  decode,
  empty,
  food,
  gyms,
  loadLabel,
  measures,
  metrics,
  next,
  recent,
  report,
  schema,
  shift,
  template,
  unit,
  type DB,
  type Day,
  type Entry,
  type Exercise,
  type Metric,
  type Plan,
  type Workout,
} from "./data.ts";
export const draftKey = "forma.draft";
type FormProps = {
  db: DB;
  save: (db: DB) => void;
  entry?: Entry;
  close: () => void;
};
const parse = (s: string) =>
  s.trim() ? Number(s.replace(",", ".")) : undefined;
const id = () => crypto.randomUUID();
function Numeric({
  name,
  value,
  required = false,
  placeholder = "",
  min = 0,
}: {
  name: string;
  value?: number;
  required?: boolean;
  placeholder?: string;
  min?: number;
}) {
  return (
    <input
      name={name}
      type="text"
      inputMode="decimal"
      required={required}
      pattern="[0-9]{1,5}([.,][0-9]{1,2})?"
      defaultValue={value}
      placeholder={placeholder || "—"}
      onChange={(e) => {
        e.target.setCustomValidity(
          (parse(e.target.value) ?? min) < min ? "Минимум " + min : "",
        );
      }}
    />
  );
}
function DateField({
  date,
  onChange,
}: {
  date?: string;
  onChange?: (s: string) => void;
}) {
  return (
    <label>
      Дата
      <input
        type="date"
        required
        max={dateStr()}
        name="date"
        defaultValue={date ?? dateStr()}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </label>
  );
}
function Actions({ entry, save, db }: FormProps) {
  return (
    <div className="actions">
      <button className="primary" type="submit">
        <Check />
        Сохранить
      </button>
      {entry && (
        <button
          type="button"
          className="danger"
          aria-label="Удалить запись"
          onClick={() => {
            if (confirm("Удалить эту запись?"))
              save({
                ...db,
                entries: db.entries.filter((e) => e.id !== entry.id),
              });
          }}
        >
          <Trash2 />
        </button>
      )}
    </div>
  );
}
export function Daily(p: FormProps & { foodFirst: boolean }) {
  const old = p.entry as Day | undefined;
  const [date, setDate] = useState(old?.date ?? dateStr());
  const existing = days(p.db).find((d) => d.date === date);
  const day = old ?? existing;
  const group = (m: typeof food | typeof measures) => (
    <fieldset>
      <legend>{m === food ? "Питание и сон" : "Тело"}</legend>
      <div className="fields">
        {(Object.keys(m) as Metric[]).map((k) => (
          <label key={k}>
            {metrics[k]}, {unit(k)}
            <Numeric
              name={k}
              value={day?.values[k]}
              min={k in measures ? 0.01 : 0}
            />
          </label>
        ))}
      </div>
      {m === measures ? (
        <>
          <label>
            Условия взвешивания
            <select name="context" defaultValue={day?.context ?? contexts[0]}>
              {contexts.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" name="approx" defaultChecked={day?.approx} />{" "}
            Примерная дата
          </label>
        </>
      ) : (
        <label>
          Креатин
          <select
            name="creatine"
            defaultValue={
              day?.creatine === undefined ? "" : String(day.creatine)
            }
          >
            <option value="">Не отмечено</option>
            <option value="true">Принимал</option>
            <option value="false">Пропустил</option>
          </select>
        </label>
      )}
    </fieldset>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (old && existing && old.id !== existing.id)
          return alert("За эту дату уже есть запись. Открой её в дневнике.");
        const f = new FormData(e.currentTarget),
          values: Day["values"] = {};
        for (const k of Object.keys(metrics) as Metric[]) {
          const n = parse(String(f.get(k)));
          if (n !== undefined) values[k] = n;
        }
        const note = String(f.get("note")).trim();
        if (!Object.keys(values).length && !note && !f.get("creatine"))
          return alert("Добавь хотя бы один показатель или заметку.");
        const item: Day = {
          id: day?.id ?? id(),
          date,
          values,
          kind: "day",
          note,
          context: f.get("context") as Day["context"],
          approx: f.has("approx"),
          creatine: f.get("creatine")
            ? f.get("creatine") === "true"
            : undefined,
        };
        p.save({
          ...p.db,
          entries: [item, ...p.db.entries.filter((e) => e.id !== day?.id)],
        });
      }}
    >
      <DateField date={date} onChange={setDate} />
      <div key={day?.id ?? "new"}>
        {!old && existing && (
          <p>За этот день уже есть запись. Изменения дополнят её.</p>
        )}
        {group(p.foodFirst ? food : measures)}
        {group(p.foodFirst ? measures : food)}
        <label>
          Заметки
          <textarea
            name="note"
            maxLength={4000}
            defaultValue={day?.note}
            placeholder="Самочувствие, изменения формы, питание…"
          />
        </label>
        <Actions {...p} entry={day} />
      </div>
    </form>
  );
}
type Row = Omit<Exercise, "load" | "reps"> & {
  weight: string;
  sets: string[];
  key: string;
};
const toRow = (i: Exercise): Row => ({
  name: i.name,
  unit: i.unit,
  weight: i.load?.toString() ?? "",
  sets: i.reps.length
    ? i.reps.map(String)
    : Array(Number(i.goal[0]) || 3).fill(""),
  goal: i.goal,
  rir: i.rir,
  key: id(),
});
export function Gym(p: FormProps) {
  const old = p.entry as Workout | undefined;
  const fresh = (plan: Plan) => ({
    plan,
    date: dateStr(),
    minutes: "",
    shoulder: "",
    note: "",
    rows: template(p.db, plan).map(toRow),
  });
  const [d, set] = useState(() => {
    if (old)
      return {
        ...fresh(old.plan),
        date: old.date,
        minutes: String(old.minutes ?? ""),
        shoulder: old.shoulder,
        note: old.note,
        rows: old.items.map(toRow),
      };
    const s = localStorage.getItem(draftKey);
    return s
      ? (JSON.parse(s) as ReturnType<typeof fresh>)
      : fresh(next(p.db).plan);
  });
  useEffect(() => {
    if (!old)
      try {
        localStorage.setItem(draftKey, JSON.stringify(d));
      } catch {
        alert("Не удалось сохранить черновик. Проверь память устройства.");
      }
  }, [d]);
  const update = (key: string, change: Partial<Row>) =>
    set({
      ...d,
      rows: d.rows.map((row) =>
        key === row.key ? { ...row, ...change } : row,
      ),
    });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const items = d.rows
      .filter((r) => r.name.trim() || r.sets.some(Boolean))
      .map((r) => ({
        name: r.name.trim(),
        unit: r.unit,
        load: r.unit === "свой вес" ? undefined : parse(r.weight),
        reps: r.sets.filter(Boolean).map(Number),
        goal: r.goal,
        rir: r.rir,
      }));
    if (!items.some((i) => i.reps.length))
      return alert("Заполни повторения хотя бы в одном подходе.");
    if (items.some((i) => !i.name)) return alert("Укажи название упражнения.");
    const w: Workout = {
      id: old?.id ?? id(),
      kind: "gym",
      date: d.date,
      plan: d.plan,
      note: d.note,
      minutes: parse(d.minutes),
      shoulder: d.shoulder,
      items,
    };
    p.save({
      ...p.db,
      skipped: p.db.skipped?.filter((d) => d !== w.date),
      entries: [w, ...p.db.entries.filter((e) => e.id !== w.id)],
    });
  }
  return (
    <form onSubmit={submit}>
      {!old && (
        <div className="tabs">
          {(["А", "Б", "Своя"] as Plan[]).map((x) => (
            <button
              type="button"
              key={x}
              className={d.plan === x ? "on" : ""}
              onClick={() => {
                if (
                  d.plan !== x &&
                  confirm(
                    "Загрузить другой шаблон? Текущие упражнения заменятся.",
                  )
                )
                  set({ ...d, plan: x, rows: fresh(x).rows });
              }}
            >
              {x === "Своя" ? x : "План " + x}
            </button>
          ))}
        </div>
      )}
      <div className="fields">
        <DateField date={d.date} onChange={(date) => set({ ...d, date })} />
        <label>
          Время, мин
          <input
            type="text"
            inputMode="numeric"
            pattern="[1-9][0-9]{0,2}"
            placeholder="—"
            value={d.minutes}
            onChange={(e) => set({ ...d, minutes: e.target.value })}
          />
        </label>
      </div>
      <p>
        Каждое поле — повторения за подход. Пустые поля не считаются.{" "}
        {!old && "Черновик сохраняется автоматически."}
      </p>
      {d.rows.map((r) => {
        const prev = gyms(p.db)
          .filter(
            (w) => w.date <= d.date && w.id !== old?.id && w.plan === d.plan,
          )
          .flatMap((w) => w.items)
          .find((i) => i.name === r.name && i.reps.length);
        return (
          <div className="exercise" key={r.key}>
            <div className="row">
              <input
                aria-label="Упражнение"
                className="exname"
                placeholder="Упражнение"
                value={r.name}
                maxLength={100}
                onChange={(e) => update(r.key, { name: e.target.value })}
              />
              <button
                type="button"
                aria-label="Убрать упражнение"
                className="mini"
                onClick={() => {
                  if (!r.sets.some(Boolean) || confirm("Убрать упражнение?"))
                    set({ ...d, rows: d.rows.filter((i) => i !== r) });
                }}
              >
                <Trash2 />
              </button>
            </div>
            {r.goal && <small>Цель {r.goal}</small>}
            {prev && (
              <small>
                {" "}
                · Было {loadLabel(prev)} × {prev.reps.join("/")}
              </small>
            )}
            <div className="inputs">
              <input
                disabled={r.unit === "свой вес"}
                aria-label={"Вес " + r.name}
                inputMode="decimal"
                pattern="[0-9]{1,4}([.,][0-9]{1,2})?"
                placeholder="Вес"
                value={r.unit === "свой вес" ? "" : r.weight}
                onChange={(e) => update(r.key, { weight: e.target.value })}
              />
              <select
                aria-label="Единица"
                value={r.unit}
                onChange={(e) =>
                  update(r.key, { unit: e.target.value as Row["unit"] })
                }
              >
                <option>кг</option>
                <option>пл.</option>
                <option>свой вес</option>
              </select>
              <input
                aria-label="Запас повторений"
                maxLength={50}
                placeholder="Запас"
                value={r.rir}
                onChange={(e) => update(r.key, { rir: e.target.value })}
              />
            </div>
            <div className="sets">
              {r.sets.map((v, i) => (
                <input
                  key={i}
                  inputMode="numeric"
                  pattern="[1-9][0-9]{0,2}"
                  aria-label={r.name + " подход " + (i + 1)}
                  placeholder={"П" + (i + 1)}
                  value={v}
                  onChange={(e) =>
                    update(r.key, {
                      sets: r.sets.map((a, j) =>
                        i === j ? e.target.value : a,
                      ),
                    })
                  }
                />
              ))}
              {r.sets.length < 50 && (
                <button
                  type="button"
                  className="soft"
                  aria-label="Добавить подход"
                  onClick={() => update(r.key, { sets: [...r.sets, ""] })}
                >
                  <Plus />
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button
        className="soft wide"
        type="button"
        onClick={() =>
          set({ ...d, rows: [...d.rows, toRow(template(p.db, "Своя")[0])] })
        }
      >
        <Plus />
        Упражнение
      </button>
      <label>
        Как плечо?
        <input
          value={d.shoulder}
          maxLength={250}
          placeholder="Ощущения на тренировке"
          onChange={(e) => set({ ...d, shoulder: e.target.value })}
        />
      </label>
      <label>
        Заметки
        <textarea
          value={d.note}
          maxLength={4000}
          onChange={(e) => set({ ...d, note: e.target.value })}
        />
      </label>
      {!old && (
        <button
          className="link"
          type="button"
          onClick={() => {
            if (confirm("Удалить черновик?")) {
              localStorage.removeItem(draftKey);
              p.close();
            }
          }}
        >
          Удалить черновик
        </button>
      )}
      <Actions {...p} />
    </form>
  );
}
export function Settings(p: FormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        p.save({
          ...p.db,
          goal: parse(String(f.get("goal")))!,
          height: parse(String(f.get("height"))),
          calories: parse(String(f.get("calories"))),
        });
      }}
    >
      <label>
        Целевой вес, кг
        <Numeric name="goal" required min={1} value={p.db.goal} />
      </label>
      <label>
        Рост, см
        <Numeric name="height" min={1} value={p.db.height} />
      </label>
      <label>
        Цель на день, ккал
        <Numeric name="calories" min={1} value={p.db.calories} />
      </label>
      <p>
        Тренировки по вторникам, четвергам и субботам. Планы А и Б чередуются
        после записи занятия. Своя тренировка идёт в зачёт недели, очередь А и Б
        сохраняется. Три разных дня с понедельника по воскресенье закрывают
        недельный план.
      </p>
      <Actions {...p} />
    </form>
  );
}
function download(text: string, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith(".json")
        ? "application/json"
        : "text/plain;charset=utf-8",
    }),
  );
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export function Export({
  db,
  weekly,
  save,
  today,
}: {
  db: DB;
  weekly: boolean;
  save?: FormProps["save"];
  today: string;
}) {
  const [period, set] = useState(weekly ? -1 : 0),
    [copied, copy] = useState(false);
  const review = checkIn(db, today);
  const from =
    period === -1 ? review.from : period ? shift(today, 1 - period) : undefined;
  const until = period === -1 ? review.until : today;
  const body = report(db, from, until);
  const hasData =
    db.entries.some((e) => e.date >= review.from && e.date <= review.until) ||
    db.skipped?.some((d) => d >= review.from && d <= review.until);
  return (
    <>
      <label>
        Период отчёта
        <select
          value={period}
          onChange={(e) => {
            set(Number(e.target.value));
            copy(false);
          }}
        >
          <option value="-1">
            Неделя · {pretty(review.from)} – {pretty(review.until)}
          </option>
          <option value="0">Всё время</option>
          <option value="7">7 дней</option>
          <option value="30">30 дней</option>
        </select>
      </label>
      {period === -1 && (
        <p>
          Проверь текст, скопируй и вставь его в свой чат по набору массы.
          Заметки тоже попадут в отчёт. Автоматической отправки нет.
        </p>
      )}
      <textarea
        className="report"
        aria-label="Текст для чата"
        value={body}
        readOnly
        onFocus={(e) => e.target.select()}
      />
      <button
        className="primary wide"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(body);
            copy(true);
          } catch {
            alert("Выдели текст отчёта и скопируй вручную.");
          }
        }}
      >
        <Clipboard />
        {copied ? "Скопировано" : "Скопировать для чата"}
      </button>
      <div className="flex">
        <button
          className="soft"
          onClick={() => download(body, "forma-" + dateStr() + ".txt")}
        >
          <Download />
          Скачать TXT
        </button>
        {typeof navigator.share === "function" && (
          <button
            className="soft"
            onClick={() => navigator.share({ text: body }).catch(() => {})}
          >
            <Share />
            Поделиться
          </button>
        )}
      </div>
      {period === -1 && save && (
        <>
          {review.sent ? (
            <button
              className="soft wide"
              onClick={() =>
                save({ ...db, sentWeek: undefined, remindAfter: undefined })
              }
            >
              Снять отметку об отправке
            </button>
          ) : (
            <button
              className="soft wide"
              disabled={!hasData}
              onClick={() =>
                save({ ...db, sentWeek: review.end, remindAfter: undefined })
              }
            >
              <Check />Я отправил отчёт
            </button>
          )}
          {review.due && (
            <button
              className="soft wide"
              onClick={() => save({ ...db, remindAfter: shift(today, 1) })}
            >
              Напомнить завтра
            </button>
          )}
          <p>
            Напоминание появляется после трёх тренировочных дней или в
            воскресенье. Отметка закрывает неделю по {pretty(review.end, true)}{" "}
            включительно.
          </p>
        </>
      )}
      <hr />
      <h2>Резервная копия</h2>
      <p>
        Полный дневник и настройки в JSON. Файл содержит личные данные. Храни
        его в надёжном месте.
      </p>
      <button
        className="soft wide"
        onClick={() =>
          download(JSON.stringify(db, null, 2), "forma-" + dateStr() + ".json")
        }
      >
        <FileJson />
        Сохранить JSON
      </button>
    </>
  );
}
export function ImportData({
  initial,
  save,
  db,
}: {
  initial: string;
  save: (data: DB) => void;
  db: DB;
}) {
  const [code, setCode] = useState(initial);
  const [error, setError] = useState("");
  function load(raw: string) {
    try {
      const data = raw.trim().startsWith("{")
        ? schema.parse(JSON.parse(raw))
        : decode(raw);
      if (
        confirm(
          "Записей для импорта — " +
            data.entries.length +
            ". " +
            (db.entries.length
              ? "Заменить текущие данные? Сохрани копию перед заменой."
              : "Загрузить дневник?"),
        )
      )
        save(data);
    } catch {
      setError(
        "Не удалось прочитать дневник. Проверь файл или вставь полную ссылку.",
      );
    }
  }
  return (
    <>
      <p>
        На iPhone сначала добавь сайт на экран «Домой» через меню «Поделиться» в
        Safari. Открой приложение с иконки и импортируй записи там.
      </p>
      <label className="soft wide">
        <Upload />
        Выбрать файл JSON
        <input
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) load(await file.text());
          }}
        />
      </label>
      <label>
        Или вставь личную ссылку с QR-кода
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="https://…"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {initial && (
        <button
          className="soft wide"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(initial);
              alert(
                "Ссылка скопирована. Вставь её в разделе «Импорт» в приложении с экрана «Домой».",
              );
            } catch {
              alert("Скопируй ссылку из поля вручную.");
            }
          }}
        >
          Скопировать для приложения
        </button>
      )}
      <button
        disabled={!code}
        className="primary wide"
        onClick={() => load(code)}
      >
        Импортировать
      </button>
    </>
  );
}
