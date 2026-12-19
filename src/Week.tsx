import { useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Download,
  Scale,
  Utensils,
} from "lucide-react";
import {
  week,
  checkIn,
  reminders,
  shift,
  pretty,
  dayNames,
  metrics,
  type DB,
} from "./data.ts";
import type { Open } from "./Dashboard.tsx";
import { calendar } from "./calendar.ts";

type Props = { db: DB; today: string; open: Open; save: (db: DB) => void };
export function Week({ db, today, open, save }: Props) {
  const w = week(db, today);
  const report = checkIn(db, today);
  const tasks = reminders(db, today);
  const skipped = w.skipped.includes(today);
  const complete = w.done.size >= 3;
  const gaps = w.standard.filter((d) => d < today && !w.done.has(d));
  function toggleSkip(date: string) {
    save({
      ...db,
      skipped: w.skipped.includes(date)
        ? db.skipped?.filter((d) => d !== date)
        : [...(db.skipped ?? []), date],
    });
  }
  const projected = w.done.size + w.upcoming.length;
  const changed = w.upcoming.some((d) => !w.standard.includes(d));
  const plan = w.upcoming
    .map(
      (date, i) =>
        dayNames[w.dates.indexOf(date)].toLowerCase() +
        " " +
        (i % 2 ? (w.plan === "А" ? "Б" : "А") : w.plan),
    )
    .join(" · ");
  const rest = w.lastDay === shift(today, -1);
  const message = complete
    ? "План выполнен. Следующая тренировка " +
      w.plan +
      " — " +
      pretty(w.nextDate) +
      "."
    : projected === 0
      ? "На этой неделе занятий не записано. Начни во вторник с плана " +
        w.plan +
        ", без двойной нагрузки."
      : projected < 3
        ? "На этой неделе по записям получится " +
          projected +
          " из 3. Не удваивай подходы. Со вторника снова обычный график."
        : changed
          ? "Вариант переноса с днём отдыха между занятиями. Если неудобно, продолжай в обычный день с плана " +
            w.plan +
            "."
          : rest
            ? "Сегодня день отдыха. Следующая тренировка " +
              w.plan +
              " — " +
              pretty(w.nextDate) +
              "."
            : w.done.has(today)
              ? "Сегодняшняя тренировка учтена. Дальше — " +
                w.plan +
                ", " +
                pretty(w.nextDate) +
                "."
              : w.nextDate === today
                ? "Сегодня по плану тренировка " + w.plan + "."
                : "Следующая тренировка " +
                  w.plan +
                  " — " +
                  pretty(w.nextDate) +
                  ".";
  return (
    <section className="card weekly">
      <div>
        <div className="row">
          <h2>
            <CalendarDays />
            Эта неделя
          </h2>
          <strong>{w.done.size} из 3</strong>
        </div>
        <div className="strip">
          {w.dates.map((date, i) => {
            const done = w.done.has(date),
              missed = w.skipped.includes(date),
              future = w.upcoming.indexOf(date);
            const state = done
              ? "done"
              : missed
                ? "missed"
                : future >= 0
                  ? "planned"
                  : "";
            const name = done
              ? "записано"
              : missed
                ? "пропуск"
                : future >= 0
                  ? "в плане"
                  : date < today
                    ? "нет записи"
                    : "отдых";
            return (
              <div
                key={date}
                className={state}
                aria-current={date === today ? "date" : undefined}
                aria-label={pretty(date) + ", " + name}
              >
                {dayNames[i]}
                <span>
                  {done ? <Check /> : missed ? "×" : Number(date.slice(-2))}
                </span>
              </div>
            );
          })}
        </div>
        {plan && <b className="route">{plan}</b>}
        <p>{message}</p>
        {((!complete && w.nextDate === today) || skipped) && (
          <button className="link" onClick={() => toggleSkip(today)}>
            {skipped ? "Отменить пропуск" : "Сегодня не иду"}
            <ChevronRight />
          </button>
        )}
        {gaps.length > 0 && (
          <details className="gaps">
            <summary>Дни без записи · {gaps.length}</summary>
            <p>
              Если занимался, добавь тренировку с фактической датой. Перенос
              засчитается автоматически. Отмечай только реальные пропуски.
            </p>
            {gaps.map((d) => (
              <button key={d} className="link" onClick={() => toggleSkip(d)}>
                {pretty(d)} ·{" "}
                {w.skipped.includes(d)
                  ? "Отменить пропуск"
                  : "Отметить пропуск"}
              </button>
            ))}
          </details>
        )}
      </div>
      <div className="todo">
        <h2>Напоминания</h2>
        <button
          className={report.due ? "urgent" : ""}
          onClick={() => open("weekly")}
        >
          <Download />
          <span>
            {report.due
              ? "Пора отправить отчёт"
              : report.pending
                ? "Отчёт отложен до завтра"
                : report.sent
                  ? "Отчёт отмечен отправленным"
                  : "Отчёт в чат · " + pretty(report.nextSunday)}
            <small>
              {report.pending
                ? pretty(report.from) + " – " + pretty(report.until)
                : report.sent
                  ? "Следующий — " + pretty(report.nextSunday)
                  : "После 3 тренировок или в воскресенье"}
            </small>
          </span>
          <ChevronRight />
        </button>
        {(tasks.needsWeight || tasks.measurements.length > 0) && (
          <button onClick={() => open("day")}>
            <Scale />
            <span>
              {tasks.needsWeight
                ? "Утренний вес · " + tasks.morning + " из 3 за 7 дней"
                : "Пора обновить замеры"}
              <small>
                {tasks.measurements.length
                  ? "Раз в 14 дней · " +
                    tasks.measurements
                      .map((k) => metrics[k].toLowerCase())
                      .join(", ")
                  : "Запиши вес утром натощак"}
              </small>
            </span>
            <ChevronRight />
          </button>
        )}
        {tasks.needsFood && (
          <button onClick={() => open("food")}>
            <Utensils />
            <span>Записать питание за сегодня</span>
            <ChevronRight />
          </button>
        )}
        <button className="link" onClick={() => open("calendar")}>
          Напоминания на iPhone
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
export function CalendarForm() {
  const [gym, setGym] = useState("19:00"),
    [review, setReview] = useState("20:00");
  function download() {
    const url = URL.createObjectURL(
      new Blob([calendar(gym, review)], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "forma.ics";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  return (
    <>
      <p>Календарь напомнит даже при закрытой Forma. Выбери местное время.</p>
      <label className="check">
        <input
          type="checkbox"
          checked={!!gym}
          onChange={() => setGym(gym ? "" : "19:00")}
        />
        Проверить план · вт, чт, сб
      </label>
      {gym && (
        <input
          type="time"
          aria-label="Время тренировки"
          value={gym}
          onChange={(e) => e.target.value && setGym(e.target.value)}
        />
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={!!review}
          onChange={() => setReview(review ? "" : "20:00")}
        />
        Отчёт за неделю · вс
      </label>
      {review && (
        <input
          type="time"
          aria-label="Время отчёта"
          value={review}
          onChange={(e) => e.target.value && setReview(e.target.value)}
        />
      )}
      <button
        className="primary wide"
        disabled={!gym && !review}
        onClick={download}
      >
        <CalendarDays />
        Скачать календарь .ics
      </button>
      <p>
        Добавь события в Календарь и разреши его уведомления. Если iPhone не
        предлагает импорт, открой файл во вложении в «Почте».
      </p>
      <p>
        В файле только обычное расписание и ссылка на сайт. Переносы и отправку
        учитывает сама Forma. События в Календаре останутся по расписанию,
        изменить или удалить их можно там же.
      </p>
    </>
  );
}
