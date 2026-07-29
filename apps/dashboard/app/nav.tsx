"use client";
import { usePathname } from "next/navigation";

export function Nav() {
  const path = usePathname();
  const link = (href: string, label: string) => (
    <a href={href} className={path === href ? "active" : ""}>{label}</a>
  );
  return (
    <nav className="nav">
      {link("/", "Ingest")}
      {link("/review", "Review")}
    </nav>
  );
}
