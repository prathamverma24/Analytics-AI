import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CirclePlay,
  Database,
  Sparkles,
  ChartNoAxesCombined,
  Plus,
  Menu,
  X,
  ChevronLeft,
  Eye,
  EyeOff,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import Preview from "./Preview";
import "./public.css";

export function Logo() {
  return (
    <span className="brand">
      <span className="mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="brandText">
        InsightFlow <span>AI</span>
      </span>
    </span>
  );
}
function Stars() {
  return (
    <div className="stars" aria-hidden="true">
      {Array.from({ length: 62 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 743) % 101) + "%",
            top: ((i * 37) % 91) + "%",
            animationDelay: -(i % 11) * 0.5 + "s",
            animationDuration: 3 + (i % 6) + "s",
          }}
        />
      ))}
    </div>
  );
}

const capabilities = [
  {
    icon: Database,
    title: "Prepare your data",
    info: "Import spreadsheets or database tables. Find gaps, duplicates and outliers, then review or undo each edit.",
  },
  {
    icon: Sparkles,
    title: "Ask your analyst",
    info: "Compare regions, rank products or check totals in plain English. Inspect the query and the rows behind each answer.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Forecast what’s next",
    info: "Compare six models on historical data and see the errors alongside each forecast before you share a report.",
  },
];
const questions = [
  [
    "What can I upload?",
    "Use a CSV, Excel workbook (.xlsx), JSON table or SQLite database. Your workspace also supports a PostgreSQL table configured by the server operator.",
  ],
  [
    "Can I analyze data without an API key?",
    "Yes. Local SQL handles totals, averages, rankings and comparisons. Forecasts, data cleaning and anomaly checks also run on your server.",
  ],
  [
    "What does the AI provider receive?",
    "Hosted planning is optional. When you enable it, the server sends your question and column names, including relevant fields from your previous question. The underlying table stays on your server.",
  ],
  [
    "Can I download my results?",
    "Download a filtered report as a PDF, export your table as Excel or CSV, and save individual visualizations as SVG files.",
  ],
];
type Props = {
  screen: string;
  navigate: (screen: string) => void;
  busy: boolean;
  notice: ReactNode;
  authenticate: (form: FormData) => void;
};
export default function Public({
  screen,
  navigate,
  busy,
  notice,
  authenticate,
}: Props) {
  const [menu, setMenu] = useState(false);
  const [show, setShow] = useState(false);
  const hero = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const login = screen === "login";
  useEffect(() => {
    window.scrollTo(0, 0);
    setShow(false);
    setMenu(false);
  }, [screen]);
  function scroll(id: string) {
    setMenu(false);
    document.getElementById(id)?.scrollIntoView({
      behavior: reduced ? "instant" : "smooth",
      block: "start",
    });
  }
  if (screen !== "landing")
    return (
      <main className="public access">
        <section>
          <button className="bare" onClick={() => navigate("landing")}>
            <ChevronLeft size={17} /> Back to home
          </button>
          <motion.form
            className="accessForm"
            key={screen}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              authenticate(new FormData(e.currentTarget));
            }}
          >
            <Logo />
            <h1>{login ? "Welcome back" : "Create your workspace"}</h1>
            <p>
              {login
                ? "Sign in to continue your analysis."
                : "Start with your own data or explore our retail sample."}
            </p>
            {notice}
            <label>
              Email
              <input
                required
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                maxLength={254}
              />
            </label>
            <label htmlFor="password">Password</label>
            <div className="password">
              <input
                id="password"
                required
                minLength={8}
                maxLength={128}
                type={show ? "text" : "password"}
                autoComplete={login ? "current-password" : "new-password"}
                name="password"
                placeholder="At least 8 characters"
              />
              <button
                className="bare"
                aria-label={show ? "Hide password" : "Show password"}
                type="button"
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <button className="cta" disabled={busy}>
              {busy ? "Please wait…" : login ? "Sign in" : "Create account"}{" "}
              <ArrowRight size={17} />
            </button>
            <div className="switchAuth">
              {login ? "New to InsightFlow?" : "Already have an account?"}{" "}
              <button
                type="button"
                className="bare"
                onClick={() => navigate(login ? "register" : "login")}
              >
                {login ? "Create an account" : "Sign in"}
              </button>
            </div>
          </motion.form>
        </section>
        <div className="portrait">
          <img
            src="/explorer.png"
            alt="An astronaut overlooking a violet valley under a ringed planet"
          />
          <Stars />
        </div>
      </main>
    );
  return (
    <main className="public" id="top">
      <div
        className="stage"
        ref={hero}
        onPointerMove={(e) => {
          if (reduced || e.pointerType !== "mouse") return;
          const bounds = e.currentTarget.getBoundingClientRect();
          hero.current?.style.setProperty(
            "--shiftX",
            (e.clientX / bounds.width - 0.5) * -12 + "px",
          );
          hero.current?.style.setProperty(
            "--shiftY",
            ((e.clientY - bounds.top) / bounds.height - 0.5) * -9 + "px",
          );
        }}
      >
        <div className="landscape">
          <img src="/horizon.png" alt="" fetchPriority="high" />
          <Stars />
          <i className="meteor" />
        </div>
        <nav className="topbar wrap" aria-label="Main navigation">
          <Logo />
          <div className={"navlinks " + (menu ? "open" : "")}>
            <button onClick={() => scroll("features")}>Features</button>
            <button onClick={() => scroll("demo")}>Live demo</button>
            <button onClick={() => scroll("how")}>How it works</button>
            <button onClick={() => scroll("faq")}>FAQ</button>
          </div>
          <div className="navActions">
            <button className="bare" onClick={() => navigate("login")}>
              Sign in
            </button>
            <button className="navCta" onClick={() => navigate("register")}>
              Get started <ArrowUpRight size={16} />
            </button>
            <button
              className="mobileNav bare"
              aria-expanded={menu}
              aria-label="Navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </nav>
        <motion.section
          className="intro wrap"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
        >
          <span className="eyebrow">
            <Sparkles size={15} fill="currentColor" strokeWidth={1.4} />{" "}
            Autonomous AI analyst
          </span>
          <h1>
            Your data.
            <br />
            <em>Clear answers.</em>
          </h1>
          <p>
            Ask questions, build dashboards, and forecast trends with your AI
            data analyst.
          </p>
          <div className="introActions">
            <button className="cta" onClick={() => navigate("register")}>
              Start analyzing <ArrowRight size={18} />
            </button>
            <button className="secondary" onClick={() => scroll("demo")}>
              <CirclePlay size={19} /> Explore demo
            </button>
          </div>
        </motion.section>
      </div>
      <Preview />
      <div className="wrap below">
        <section id="features">
          <div className="sectionTag">Features</div>
          <h2>
            From raw files to <em>insights.</em>
          </h2>
          <div className="featureGrid">
            {capabilities.map(({ icon: Icon, title, info }, i) => (
              <motion.div
                className="feature"
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.09 * i }}
              >
                <Icon size={25} />
                <h3>{title}</h3>
                <p>{info}</p>
              </motion.div>
            ))}
          </div>
        </section>
        <section id="how" className="steps">
          <div className="howArt">
            <img
              src="/explorer.png"
              loading="lazy"
              alt="An explorer above a winding river on a distant planet"
            />
            <Stars />
          </div>
          <div>
            <div className="sectionTag">How it works</div>
            <h2>
              Explore your first <em>dataset.</em>
            </h2>
            <ol>
              <li>
                Create a workspace and choose the synthetic Indian retail
                dataset.
              </li>
              <li>
                Ask “Which region generated the highest profit?” and inspect the
                results.
              </li>
              <li>Apply a date filter in Reports and export your findings.</li>
            </ol>
            <button className="cta" onClick={() => navigate("register")}>
              Create workspace <ArrowRight size={17} />
            </button>
          </div>
        </section>
        <section id="faq">
          <div>
            <div className="sectionTag">FAQ</div>
            <h2>
              Common <em>questions.</em>
            </h2>
          </div>
          <div>
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <footer>
          <Logo />
          <button onClick={() => scroll("top")} className="bare">
            Back to top ↑
          </button>
        </footer>
      </div>
    </main>
  );
}
