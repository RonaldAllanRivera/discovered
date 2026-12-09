import StuckReportApp from "@/components/StuckReportApp";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[70rem] px-5 pt-10 pb-20 sm:px-8 sm:pt-12">
      <header className="max-w-[46rem]">
        <h1 className="text-[2.5rem] leading-[1.1] font-bold tracking-[-0.015em] text-ink sm:text-5xl">
          Stuck candidates
        </h1>
        <p className="mt-3 text-xl leading-snug text-steel">
          Drop in this week&apos;s export. Get one ready-to-send email per hiring manager.
        </p>
        <p className="mt-4 flex items-center gap-2 text-[0.95rem] text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-[1.1rem] shrink-0 text-workwear"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="4" y="9" width="12" height="8.5" rx="1.5" />
            <path d="M6.75 9V6.5a3.25 3.25 0 0 1 6.5 0V9" />
          </svg>
          Your file stays on this computer. Nothing is uploaded.
        </p>
      </header>
      <StuckReportApp />
    </main>
  );
}
