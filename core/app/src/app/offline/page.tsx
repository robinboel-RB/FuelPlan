export default function OfflinePage() {
  return <main className="fp-shell min-h-screen flex items-center justify-center">
    <section className="fp-card fp-narrow space-y-4">
      <p className="fp-kicker">FuelPlan</p>
      <h1 className="fp-title">Offline</h1>
      <p className="fp-copy">Deze pagina is niet op je telefoon bewaard. Je kan je trainingsplan op Home openen. Voor meldingen heb je internet nodig.</p>
      <a href="/" className="fp-primary">Naar Home</a>
    </section>
  </main>;
}
