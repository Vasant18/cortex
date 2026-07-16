export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body style={{ fontFamily: "system-ui", maxWidth: 820, margin: "2rem auto", padding: "0 1rem" }}>
    <h1>Cortex</h1><nav style={{ display: "flex", gap: 12, marginBottom: 24 }}><a href="/">Ingest</a><a href="/review">Review</a></nav>
    {children}</body></html>);
}
