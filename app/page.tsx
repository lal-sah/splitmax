import Calculator from "@/components/Calculator";

export default function Home() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Split<span className="text-emerald-600">Max</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Split one checkout across your cards and gift cards to beat bonus caps and earn the most cash back.
          </p>
        </div>
      </header>
      <Calculator />
      <footer className="mt-10 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
        Estimates only, not financial advice. Card terms, categories, caps and merchant checkout rules change often, and
        many of the rules in SplitMax haven&apos;t been verified against current terms. Check your card&apos;s terms and
        the merchant&apos;s checkout before you buy. SplitMax doesn&apos;t store your card numbers: your wallet settings
        stay in this browser.
      </footer>
    </main>
  );
}
