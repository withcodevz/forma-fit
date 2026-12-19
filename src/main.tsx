import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  NotebookText,
  ChartNoAxesCombined,
  Download,
  Settings2,
  Plus,
  X,
  ChevronRight,
  Dumbbell,
  Scale,
  Utensils,
  Upload,
  CalendarDays,
  LockKeyhole,
} from "lucide-react";
import {
  dateStr,
  empty,
  fmt,
  keys,
  metrics,
  recent,
  schema,
  stats,
  unit,
  type DB,
  type Entry,
} from "./data.ts";
import { example } from "./demo.ts";
import { Analytics, Home, type Open } from "./Dashboard.tsx";
import {
  Daily,
  draftKey,
  Export,
  Gym,
  ImportData,
  Settings,
} from "./Forms.tsx";

import { Week, CalendarForm } from "./Week.tsx";
import "./style.css";

const storageKey = "forma.v1";
const link = location.hash.startsWith("#import=") ? location.href : "";
if (link) history.replaceState(null, "", location.pathname);
const sections = [
  ["Обзор", LayoutDashboard],
  ["Дневник", NotebookText],
  ["Аналитика", ChartNoAxesCombined],
] as const;
const titles = {
  add: "Добавить запись",
  day: "Вес и замеры",
  food: "Питание и сон",
  gym: "Тренировка",
  export: "Экспорт",
  weekly: "Отчёт за неделю",
  calendar: "Календарь iPhone",
  settings: "Настройки",
  import: "Импорт",
  start: "Мой дневник",
};
type Modal = keyof typeof titles;
function initial() {
  const raw = localStorage.getItem(storageKey);
  return raw ? schema.parse(JSON.parse(raw)) : null;
}
function App() {
  const [db, setDb] = useState<DB | null>(initial),
    [today, setToday] = useState(dateStr()),
    [page, pageTo] = useState(0),
    [filter, filterTo] = useState(0);
  const [modal, show] = useState<Modal | null>(link ? "import" : null),
    [edit, setEdit] = useState<Entry>(),
    [toast, say] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    [draft, refresh] = useState(0);
  const demo = !db,
    view = db ?? example();
  function close() {
    show(null);
    setEdit(undefined);
    refresh(draft + 1);
  }
  function navigate(n: number) {
    pageTo(n);
    filterTo(0);
    window.scrollTo(0, 0);
  }
  const open: Open = (m, e) => {
    if (m === "log" || m === "analysis") return navigate(m === "log" ? 1 : 2);
    if (e && demo) {
      show("start");
      return;
    }
    setEdit(e);
    show(m);
  };
  function save(data: DB) {
    try {
      const result = schema.parse(data);
      localStorage.setItem(storageKey, JSON.stringify(result));
      if ((modal === "gym" && !edit) || modal === "import")
        localStorage.removeItem(draftKey);
      setDb(result);
      say("Сохранено на устройстве");
      close();
    } catch {
      alert(
        "Запись не сохранена. Проверь значения и свободное место на устройстве.",
      );
    }
  }
  useEffect(() => {
    if (modal) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
      document.body.style.overflow = "hidden";
    } else {
      dialog.current?.close();
      document.body.style.overflow = "";
    }
  }, [modal]);
  useEffect(() => {
    const t = setTimeout(() => say(""), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const update = () => setToday(dateStr());
    const t = setInterval(update, 30000);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(t);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const props = { db: view, open, today },
    form = { db: db ?? empty, save, entry: edit, close };
  const entries = recent(view).filter(
    (e) => filter === 0 || e.kind === (filter === 1 ? "gym" : "day"),
  );
  return (
    <>
      <header>
        <div className="wrap top">
          <button
            className="logo"
            aria-label="Forma"
            onClick={() => navigate(0)}
          >
            <svg viewBox="0 0 42 32">
              <path
                fill="currentColor"
                d="M0 30 10 2H19L9 30ZM12 30 22 2H31L21 30ZM26 24 34 2H43L35 24Z"
              />
            </svg>
            FORMA
          </button>
          <nav>
            {sections.map(([title, Icon], i) => (
              <button
                key={title}
                className={page === i ? "selected" : ""}
                onClick={() => navigate(i)}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="export"
              aria-label="Экспорт"
              onClick={() => show("export")}
            >
              <Download />
              <span>Экспорт</span>
            </button>
            <button
              className="icon"
              aria-label="Настройки"
              onClick={() => show("settings")}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading row">
          <div>
            <h1>{["Мой прогресс", "Дневник", "Аналитика"][page]}</h1>
            {demo ? (
              <button className="demo" onClick={() => show("start")}>
                Пример данных · Открыть свой дневник <ChevronRight />
              </button>
            ) : (
              <div className="date">
                {new Date(today + "T12:00").toLocaleDateString("ru-RU", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </div>
            )}
          </div>
          <button
            className="primary add"
            aria-label="Добавить запись"
            onClick={() => show("add")}
          >
            <Plus />
            <span>Добавить запись</span>
          </button>
        </div>
        {page === 0 ? (
          <>
            {db && <Week {...props} save={save} />}
            <Home {...props} />
          </>
        ) : page === 2 ? (
          <Analytics {...props} />
        ) : (
          <section className="card log">
            <div className="tabs">
              {["Все", "Тренировки", "Замеры и еда"].map((name, i) => (
                <button
                  key={i}
                  className={filter === i ? "on" : ""}
                  onClick={() => filterTo(i)}
                >
                  {name}
                </button>
              ))}
            </div>
            {!entries.length && (
              <div className="empty">Здесь пока нет записей</div>
            )}
            {entries.map((e) => (
              <button
                className="logrow"
                key={e.id}
                onClick={() => open(e.kind === "gym" ? "gym" : "day", e)}
              >
                {e.kind === "gym" ? <Dumbbell /> : <CalendarDays />}
                <div>
                  <strong>
                    {e.kind === "gym" ? "Тренировка " + e.plan : "Дневник дня"}{" "}
                    · {e.kind === "day" && e.approx ? "≈ " : ""}
                    {e.date.split("-").reverse().join(".")}
                  </strong>
                  <small>
                    {e.kind === "gym"
                      ? stats(e).sets + " подх. · " + stats(e).reps + " повт."
                      : keys
                          .filter((k) => e.values[k] !== undefined)
                          .map(
                            (k) =>
                              metrics[k] +
                              " " +
                              fmt(e.values[k]!) +
                              " " +
                              unit(k),
                          )
                          .join(" · ")}
                  </small>
                  {e.note && <small>{e.note}</small>}
                </div>
                <ChevronRight />
              </button>
            ))}
          </section>
        )}
        <footer>
          <span>
            <LockKeyhole />
            Данные хранятся на этом устройстве
          </span>
          <button className="link" onClick={() => show("import")}>
            <Upload />
            Импорт
          </button>
        </footer>
      </main>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        {modal && (
          <div className="sheet">
            <div className="row modalhead">
              <h2>
                {titles[modal]}
                {edit?.kind === "gym" ? " " + edit.plan : ""}
              </h2>
              <button className="icon" aria-label="Закрыть" onClick={close}>
                <X />
              </button>
            </div>
            {demo &&
              ["gym", "day", "food", "export", "settings"].includes(modal) && (
                <p className="hint">
                  {modal === "export"
                    ? "Это пример отчёта с вымышленными данными."
                    : "При сохранении откроется твой дневник без демонстрационных записей."}
                </p>
              )}
            {modal === "start" && (
              <>
                <p>
                  Сейчас показан пример. Загрузи свои записи или начни с пустой
                  истории.
                </p>
                <button className="primary wide" onClick={() => show("import")}>
                  <Upload />
                  Импортировать дневник
                </button>
                <button className="soft wide" onClick={() => show("settings")}>
                  Начать с нуля
                </button>
              </>
            )}
            {modal === "add" &&
              (
                [
                  ["gym", Dumbbell, "Тренировка"],
                  ["day", Scale, "Вес и замеры"],
                  ["food", Utensils, "Питание и сон"],
                  ["import", Upload, "Импорт"],
                ] as const
              ).map(([m, Icon, name]) => (
                <button key={m} className="option" onClick={() => show(m)}>
                  <Icon />
                  {name}
                  <ChevronRight />
                </button>
              ))}
            {modal === "gym" && <Gym {...form} />}
            {(modal === "day" || modal === "food") && (
              <Daily {...form} foodFirst={modal === "food"} />
            )}
            {modal === "settings" && (
              <>
                <Settings {...form} />
                <button className="soft wide" onClick={() => show("calendar")}>
                  <CalendarDays />
                  Напоминания на iPhone
                </button>
                <hr />
                <button className="soft wide" onClick={() => show("import")}>
                  <Upload />
                  Импорт
                </button>
                <p>
                  Дневник хранится локально. Для переноса на другой телефон
                  сохрани JSON в разделе «Экспорт». На iPhone открой сайт в
                  Safari и выбери «Поделиться» → «На экран Домой».
                </p>
              </>
            )}
            {modal === "calendar" && <CalendarForm />}
            {(modal === "export" || modal === "weekly") && (
              <Export
                db={view}
                weekly={modal === "weekly"}
                save={db ? save : undefined}
                today={today}
              />
            )}
            {modal === "import" && (
              <ImportData db={db ?? empty} initial={link} save={save} />
            )}
          </div>
        )}
      </dialog>
      {toast && <div role="status">{toast}</div>}
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
try {
  initial();
  root.render(<App />);
} catch {
  root.render(
    <main className="wrap">
      <h1>Нет доступа к дневнику</h1>
      <p>
        Проверь, разрешено ли хранение данных в браузере. Существующие записи не
        изменены.
      </p>
    </main>,
  );
}
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
