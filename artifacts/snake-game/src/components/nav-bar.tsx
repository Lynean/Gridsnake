import { Link, useLocation } from "wouter";
import { Terminal, Swords, FlaskConical, Trophy, BookOpen } from "lucide-react";

export function NavBar() {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Online Arena", icon: Swords },
    { href: "/sandbox", label: "My Sandbox", icon: FlaskConical },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { href: "/guide", label: "Guide", icon: BookOpen },
  ];

  return (
    <nav className="sticky top-0 z-50 border-b border-primary/20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="max-w-7xl mx-auto px-4 h-12 flex items-center justify-between gap-6">
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <Terminal className="w-4 h-4 text-primary" />
          <span className="font-bold text-sm uppercase tracking-widest text-primary">
            Null_Sector
          </span>
        </Link>

        <div className="flex items-center gap-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href || (href !== "/" && location.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-widest transition-colors rounded-sm
                  ${active
                    ? "bg-primary/15 text-primary border border-primary/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                  }`}
                data-testid={`nav-${label.toLowerCase().replace(/\s/g, "-")}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
