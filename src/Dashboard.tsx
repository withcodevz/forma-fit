import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Pencil,
  Plus,
  Repeat2,
  Scale,
  Target,
  TrendingUp,
  Utensils,
  Layers,
  Activity,
} from "lucide-react";
import {
  contexts,
  days,
  fmt,
  gyms,
  keys,
  label,
  loadLabel,
  mean,
  measures,
  metrics,
  next,
  week as trainingWeek,
  pretty,
  shift,
  sign,
  stats,
  strength,
  template,
  trend,
  unit,
  type DB,
  type Day,
  type Entry,
  type Metric,
  type Workout,
} from "./data.ts";
export type Open = (
  page:
    | "gym"
    | "day"
    | "food"
    | "settings"
    | "log"
    | "analysis"
    | "weekly"
    | "calendar",
  entry?: Entry,
) => void;
export type Props = { db: DB; today: string; open: Open };
const periods = [7, 30, 90, 0];
function Graph({
  db,
  today,
  open,
  detail = false,
}: Props & { detail?: boolean }) {
  const [range, setRange] = useState(30),
    [active, setActive] = useState(-1),
    [metric, select] = useState<Metric>("weight"),
    [morning, setMorning] = useState(false);
  const data = days(db)
    .filter(
      (d) =>
        d.values[metric] !== undefined &&
        (!range || d.date >= shift(today, 1 - range)) &&
        (!morning || metric !== "weight" || d.context === contexts[0]),
    )
    .reverse();
  const values = data.map((d) => d.values[metric]!);
  const last = values.at(-1),
    delta = last !== undefined ? last - values[0] : 0;
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const step = Math.max(
    metric === "kcal" ? 50 : 0.25,
    Math.ceil((hi - lo) * 1.16) / 4,
  );
  const low = Math.max(0, Math.round(((hi + lo) / 2 - step * 2) * 4) / 4);
  const ms = (d: Day) => Date.parse(d.date);
  const pts = data.map((d, i) => ({
    x:
      data.length === 1
        ? 50
        : ms(data[0]) === ms(data.at(-1)!)
          ? (i * 100) / (data.length - 1)
          : (100 * (ms(d) - ms(data[0]))) / (ms(data.at(-1)!) - ms(data[0])),
    y: 100 - ((values[i] - low) * 25) / step,
  }));
  const line = pts
    .map(({ x, y }, i) => {
      if (!i) return "M" + x + " " + y;
      const p = pts[i - 1],
        dx = (x - p.x) * 0.4;
      return (
        "C" +
        (p.x + dx) +
        " " +
        p.y +
        " " +
        (x - dx) +
        " " +
        y +
        " " +
        x +
        " " +
        y
      );
    })
    .join(" ");
  const idx = pts[active] ? active : pts.length - 1,
    point = pts[idx],
    d = data[idx];
  return (
    <section className="graph card">
      <div className="row">
        <h2>
          <Scale />
          {detail ? (
            <select
              aria-label="Показатель"
              value={metric}
              onChange={(e) => {
                select(e.target.value as Metric);
                setActive(-1);
              }}
            >
              {keys.map((k) => (
                <option key={k} value={k}>
                  {metrics[k]}
                </option>
              ))}
            </select>
          ) : (
            "Вес тела"
          )}
        </h2>
        <div className="switch">
          {periods.map((n) => (
            <button
              key={n}
              className={n === range ? "on" : ""}
              onClick={() => {
                setRange(n);
                setActive(-1);
              }}
            >
              {n ? n + "д" : "Всё"}
            </button>
          ))}
        </div>
      </div>
      {detail && metric === "weight" && (
        <label className="check">
          <input
            type="checkbox"
            checked={morning}
            onChange={() => {
              setMorning(!morning);
              setActive(-1);
            }}
          />{" "}
          Только утром натощак
        </label>
      )}
      {!d ? (
        <div className="empty">
          За этот период записей нет
          <button className="soft" onClick={() => open("day")}>
            <Plus />
            Добавить замер
          </button>
        </div>
      ) : (
        <>
          <div className="number">
            {fmt(values[idx])}
            <small>{unit(metric)}</small>
            {values.length > 1 && active < 0 && (
              <span className={"delta " + (delta < 0 ? "minus" : "")}>
                <TrendingUp />
                {sign(delta)} {unit(metric)}
              </span>
            )}
          </div>
          <div className="subtitle">
            {label(d)}
            {metric === "weight" ? " · " + d.context.toLowerCase() : ""}
          </div>
          <div
            className="plot"
            tabIndex={0}
            role="slider"
            aria-label="Точки графика"
            aria-valuemin={1}
            aria-valuemax={data.length}
            aria-valuenow={idx + 1}
            aria-valuetext={label(d) + " " + fmt(values[idx])}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setActive(Math.max(0, idx - 1));
              if (e.key === "ArrowRight")
                setActive(idx === pts.length - 1 ? -1 : idx + 1);
            }}
            onPointerLeave={() => setActive(-1)}
            onPointerDown={pick}
            onPointerMove={pick}
            onPointerUp={(e) => {
              if (e.pointerType === "touch")
                setTimeout(() => setActive(-1), 2400);
            }}
          >
            {[4, 3, 2, 1, 0].map((n) => (
              <div
                className="gridline"
                key={n}
                style={{ top: (4 - n) * 25 + "%" }}
              >
                <span>{fmt(low + n * step)}</span>
              </div>
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="#ffcc3d" stopOpacity=".34" />
                  <stop offset="1" stopColor="#ffcc3d" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {pts.length > 1 && (
                <>
                  <path d={line + "L100 100 L0 100Z"} fill="url(#fill)" />
                  <path
                    d={line}
                    fill="none"
                    stroke="#ffcf48"
                    strokeWidth="3"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
            </svg>
            {pts.length < 12 &&
              pts.map((p, i) => (
                <i
                  className="dot"
                  key={i}
                  style={{ left: p.x + "%", top: p.y + "%" }}
                />
              ))}
            <div
              className="cursor"
              style={{ left: point.x + "%", top: point.y + "%" }}
            />
            {Array.from({ length: Math.min(5, data.length) }, (_, i) =>
              Math.round(
                (i * (data.length - 1)) /
                  Math.max(1, Math.min(4, data.length - 1)),
              ),
            ).map((n, i, a) => (
              <span
                className="tick"
                key={n}
                style={{
                  left: pts[n].x + "%",
                  transform:
                    "translateX(-" +
                    (pts[n].x > 90 ? 88 : pts[n].x < 10 ? 15 : 50) +
                    "%)",
                }}
              >
                {i === 0 ||
                i === a.length - 1 ||
                (pts[n].x - pts[a[i - 1]].x > 20 && 100 - pts[n].x > 20)
                  ? label(data[n])
                  : ""}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 100) / r.width;
    setActive(
      pts.reduce(
        (best, p, i) =>
          Math.abs(x - p.x) < Math.abs(x - pts[best].x) ? i : best,
        0,
      ),
    );
  }
}
function Goal({ db, open }: Props) {
  const w = days(db)
    .filter((d) => d.values.weight)
    .map((d) => d.values.weight!);
  const left = db.goal - w[0],
    start = w.at(-1),
    percent =
      start === undefined
        ? 0
        : left <= 0
          ? 100
          : Math.max(0, Math.round((100 * (w[0] - start)) / (db.goal - start)));
  return (
    <section className="card goal">
      <div className="row">
        <h2>
          <Target />
          Цель · {fmt(db.goal)} кг
        </h2>
        <button
          aria-label="Настроить цель"
          className="mini"
          onClick={() => open("settings")}
        >
          <Pencil />
        </button>
      </div>
      <div className="bar">
        <div style={{ width: percent + "%" }} />
      </div>
      <div className="row muted">
        <span>
          {!start
            ? "Добавь первый вес"
            : left > 0
              ? "Осталось " + fmt(left) + " кг"
              : "Цель достигнута"}
        </span>
        <strong>{percent}%</strong>
      </div>
    </section>
  );
}
function Session({ db, open, today }: Props) {
  const { date, plan } = next(db, today),
    draft = localStorage.getItem("forma.draft");
  return (
    <section className="session">
      <img src="./dumbbell.webp" alt="" />
      <div>
        <b>
          <CalendarDays />
          {draft
            ? "Черновик"
            : (date === today
                ? "Сегодня"
                : date === shift(today, 1)
                  ? "Завтра"
                  : new Date(date + "T12:00").toLocaleDateString("ru", {
                      weekday: "short",
                    })) +
              ", " +
              pretty(date, true)}
        </b>
        <h2>{draft ? "В процессе" : "Тренировка " + plan}</h2>
        <p>
          {draft
            ? "Подходы сохранены"
            : template(db, plan).length + " упражнений"}
        </p>
      </div>
      <button onClick={() => open("gym")}>
        {draft ? "Продолжить" : "Начать"}
        <ArrowRight />
      </button>
    </section>
  );
}
function Nutrition({ db, open, today }: Props) {
  const day = days(db).find(
    (d) =>
      d.date === today &&
      (d.values.kcal !== undefined ||
        d.values.protein !== undefined ||
        d.values.fat !== undefined ||
        d.values.carbs !== undefined),
  );
  const v = day?.values,
    kcal = v?.kcal,
    goal = db.calories;
  const macros = ["protein", "fat", "carbs"] as const;
  return (
    <section className="card nutrition">
      <div className="row">
        <h2>
          <Utensils />
          Питание сегодня
        </h2>
        <button
          className="mini"
          aria-label="Записать питание"
          onClick={() => open("food", day)}
        >
          {day ? <Pencil /> : <Plus />}
        </button>
      </div>
      <div className="meal">
        <div
          className="ring"
          style={{
            background:
              "conic-gradient(var(--gold) " +
              (goal && kcal ? Math.min(100, (kcal / goal) * 100) : 0) +
              "%,#36373b 0)",
          }}
        >
          <div>
            <Flame />
            <strong>{kcal === undefined ? "—" : fmt(kcal)}</strong>
            <small>{goal ? "из " + fmt(goal) + " " : ""}ккал</small>
          </div>
        </div>
        <div>
          {macros.map((k) => (
            <div key={k} className={"macro " + k}>
              {metrics[k]}
              <strong>{v?.[k] === undefined ? "—" : fmt(v[k])} г</strong>
            </div>
          ))}
        </div>
      </div>
      {!day && (
        <button className="soft wide" onClick={() => open("food")}>
          Записать КБЖУ
        </button>
      )}
    </section>
  );
}
export function WorkoutSummary({ w, db }: { w: Workout; db: DB }) {
  const s = stats(w);
  return (
    <>
      <div className="summary">
        <span>
          <Clock3 />
          {w.minutes || "—"} мин
        </span>
        <span>
          <Layers />
          {s.sets} подх.
        </span>
        <span>
          <Repeat2 />
          {s.reps} повт.
        </span>
      </div>
      <div className="table">
        <div>
          <span>Упражнение</span>
          <span>Вес</span>
          <span>Повторения</span>
        </div>
        {w.items.map((i, j) => {
          const diff = strength(db, w, i);
          return (
            <div key={j}>
              <strong>{i.name}</strong>
              <span>{loadLabel(i)}</span>
              <span>
                {i.reps.join(" / ") || "Пропуск"}
                {diff !== undefined && diff !== 0 && (
                  <em className={diff > 0 ? "positive" : "minus"}>
                    {" "}
                    {sign(diff)}
                  </em>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
export function Home(p: Props) {
  const w = gyms(p.db)[0];
  return (
    <div className="dashboard">
      <Graph {...p} />
      <aside>
        <Session {...p} />
        <Goal {...p} />
      </aside>
      <section className="card last">
        <div className="row">
          <h2>
            <Dumbbell />
            Последняя тренировка
          </h2>
          <button className="link" onClick={() => p.open("log")}>
            История
            <ChevronRight />
          </button>
        </div>
        {w ? (
          <>
            <button className="work-title" onClick={() => p.open("gym", w)}>
              <b>{w.plan}</b>Тренировка {w.plan}
              <small>{pretty(w.date, true)}</small>
              <ChevronRight />
            </button>
            <WorkoutSummary w={w} db={p.db} />
          </>
        ) : (
          <div className="empty">
            Здесь появятся твои подходы
            <button className="soft" onClick={() => p.open("gym")}>
              Записать тренировку
            </button>
          </div>
        )}
      </section>
      <div className="stack">
        <Nutrition {...p} />
        <Analysis {...p} compact />
      </div>
    </div>
  );
}
function Analysis({ db, today, compact, open }: Props & { compact?: boolean }) {
  const { a, b, change } = trend(db, today),
    all = days(db),
    weights = all.filter((d) => d.values.weight),
    w = gyms(db)[0];
  const diff =
    weights.length > 1
      ? weights[0].values.weight! - weights.at(-1)!.values.weight!
      : undefined;
  const week = all.filter((d) => d.date >= shift(today, -6) && d.date <= today);
  const kcals = mean(week.flatMap((d) => d.values.kcal ?? []));
  return (
    <section className="card insights">
      <div className="row">
        <h2>
          <Activity />
          Анализ прогресса
        </h2>
        {compact && (
          <button
            className="mini"
            aria-label="Открыть аналитику"
            onClick={() => open("analysis")}
          >
            <ArrowUpRight />
          </button>
        )}
      </div>
      {diff !== undefined && (
        <p>
          С {label(weights.at(-1)!)} вес изменился на <b>{sign(diff)} кг</b>.{" "}
          {new Set(weights.map((d) => d.context)).size > 1
            ? "Условия взвешиваний различаются."
            : ""}
        </p>
      )}
      <p>
        {a.n ? "Средний вес утром за 7 дней — " + fmt(a.avg!) + " кг. " : ""}
        {change === undefined
          ? "Для сравнения недель нужно по 3 утренних замера. За эту неделю " +
            a.n +
            ", за прошлую " +
            b.n +
            "."
          : "Изменение за неделю " + sign(change) + " кг."}
      </p>
      {!compact && (
        <>
          {kcals !== undefined && (
            <p>
              Питание за 7 дней в среднем <b>{fmt(kcals)} ккал</b> в день с
              записью.
              {db.calories
                ? " Разница с целью " + sign(kcals - db.calories) + " ккал."
                : ""}
            </p>
          )}
          <p>
            На этой неделе дней с тренировками{" "}
            <b>{trainingWeek(db, today).done.size}</b> из 3 по плану.
          </p>
          {w?.shoulder && <p>Плечо на последней тренировке — {w.shoulder}.</p>}
        </>
      )}
    </section>
  );
}
export function Analytics(p: Props) {
  const { db } = p,
    w = gyms(db)[0];
  return (
    <div className="dashboard">
      <Graph {...p} detail />
      <Analysis {...p} />
      <section className="card">
        <h2>
          <Dumbbell />
          Прогресс по упражнениям
        </h2>
        <p>
          Сравниваем повторения в одинаковой программе при том же весе и числе
          подходов.
        </p>
        {w ? (
          <WorkoutSummary w={w} db={db} />
        ) : (
          <p>Добавь тренировку для сравнения.</p>
        )}
        <p>
          Если сравнения пока нет, показаны только результаты последней
          тренировки.
        </p>
      </section>
      <section className="card">
        <h2>
          <Scale />
          Замеры
        </h2>
        {(Object.keys(measures) as (keyof typeof measures)[]).map((k) => {
          const vals = days(db).flatMap((d) => d.values[k] ?? []);
          return (
            <div className="row measure" key={k}>
              {metrics[k]}
              <b>
                {vals.length ? fmt(vals[0]) + " " + unit(k) : "—"}{" "}
                {vals.length > 1
                  ? " (" + sign(vals[0] - vals.at(-1)!) + ")"
                  : ""}
              </b>
            </div>
          );
        })}
        <button className="soft wide" onClick={() => p.open("day")}>
          Добавить замеры
        </button>
      </section>
    </div>
  );
}
