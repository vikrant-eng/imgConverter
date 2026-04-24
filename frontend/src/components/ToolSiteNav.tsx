interface ToolSiteNavProps {
  currentTool: "converter" | "watermark";
  onNavigate: (path: "/" | "/watermark") => void;
}

const toolCategories = ["AI tools", "Developer utilities", "Education", "Productivity"];

export function ToolSiteNav({ currentTool, onNavigate }: ToolSiteNavProps) {
  return (
    <nav className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[2rem] border border-line bg-white/75 px-5 py-4 shadow-panel backdrop-blur">
      <div>
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="text-left"
        >
          <p className="font-display text-2xl font-semibold text-ink">ToolOneX</p>
          <p className="text-sm text-stone-500">Best websites in one place</p>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {toolCategories.map((item) => (
          <span
            key={item}
            className="rounded-full border border-line bg-accentSoft px-4 py-2 text-sm font-medium text-accent"
          >
            {item}
          </span>
        ))}
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            currentTool === "converter"
              ? "bg-ink text-white"
              : "border border-line bg-white text-stone-700"
          }`}
        >
          Converter
        </button>
        <button
          type="button"
          onClick={() => onNavigate("/watermark")}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            currentTool === "watermark"
              ? "bg-ink text-white"
              : "border border-line bg-white text-stone-700"
          }`}
        >
          Watermark
        </button>
      </div>
    </nav>
  );
}

