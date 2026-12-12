interface HeaderNavProps {
  hospitalName: string;
  onBookClick: () => void;
}

export function HeaderNav({ hospitalName, onBookClick }: HeaderNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
        <a
          href="#top"
          className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
        >
          {hospitalName}
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#specialists"
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
          >
            Specialists
          </a>
          <a
            href="#transit"
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
          >
            Campus Transit
          </a>
          <a
            href="#appointments"
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
          >
            Appointments
          </a>
          <a
            href="#benchmarks"
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 transition-colors"
          >
            Performance
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onBookClick}
            className="whitespace-nowrap shrink-0 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 cursor-pointer"
          >
            Book Appointment
          </button>
        </div>
      </div>
    </header>
  );
}
