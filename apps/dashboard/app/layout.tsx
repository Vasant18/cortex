import "./globals.css";
import { Nav } from "./nav.js";

export const metadata = { title: "Cortex", description: "Personal knowledge ingestion" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <header className="topbar">
            <span className="brand">
              <span className="brand-mark">◆</span>
              Cortex
              <span className="brand-sub">knowledge ingest</span>
            </span>
            <Nav />
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
