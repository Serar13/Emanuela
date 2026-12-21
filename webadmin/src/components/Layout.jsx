import { useAuth } from "../auth/AuthContext";

// Grupate pe ce face omul: 16 butoane la rând erau greu de parcurs, iar
// „Campanii” și „Promoții” se confundau (acum au și o explicație scurtă).
export const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: "📊", group: "Zi de zi" },
  { key: "orders", label: "Comenzi", icon: "🛍️", group: "Zi de zi" },
  { key: "offerRequests", label: "Cereri Evenimente", icon: "🎉", group: "Zi de zi" },
  { key: "users", label: "Clienți & Fidelitate", icon: "👥", group: "Zi de zi" },
  { key: "statistics", label: "Statistici", icon: "📈", group: "Zi de zi" },
  { key: "campaigns", label: "Campanii de sezon", hint: "Crăciun, Paște: temă + produse", icon: "🎄", group: "Marketing" },
  { key: "promotions", label: "Promoții & coduri", hint: "Happy Hour, ultima oră, coduri", icon: "🏷️", group: "Marketing" },
  { key: "notifications", label: "Notificări Push", icon: "🔔", group: "Marketing" },
  { key: "products", label: "Produse", icon: "🍰", group: "Catalog" },
  { key: "categories", label: "Categorii", icon: "🗂️", group: "Catalog" },
  { key: "candyBarSettings", label: "Candy Bar", icon: "🍬", group: "Catalog" },
  { key: "siteContent", label: "Conținut site", icon: "✦", group: "Site" },
  { key: "blog", label: "Blog", icon: "✍️", group: "Site" },
  { key: "reviews", label: "Recenzii", icon: "⭐", group: "Site" },
  { key: "locations", label: "Locații & program", icon: "📍", group: "Setări" },
  { key: "orderSettings", label: "Setări comenzi", icon: "🕒", group: "Setări" }
];

export default function Layout({ active, onNavigate, children }) {
  const { profile, logout } = useAuth();
  const current = NAV_ITEMS.find((n) => n.key === active);

  return (
    <div className="admin-app">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-logo">🍰</span>
          <div>
            <h2>Laborator Emanuela</h2>
            <span>Panou de Administrare</span>
          </div>
        </div>

        <nav className="admin-nav">
          {NAV_ITEMS.map((item, index) => (
            <div key={item.key} className="nav-entry">
              {item.group !== NAV_ITEMS[index - 1]?.group && <div className="nav-group">{item.group}</div>}
              <button
                className={`nav-item ${active === item.key ? "active" : ""}`}
                onClick={() => onNavigate(item.key)}
                title={item.hint || item.label}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-text">
                  {item.label}
                  {item.hint && <small className="nav-hint">{item.hint}</small>}
                </span>
              </button>
            </div>
          ))}
        </nav>

        <div className="admin-footer">
          <p>
            <strong>{profile?.name || profile?.email || "Admin"}</strong>
            <br />
            <small>{profile?.email}</small>
          </p>
          <button className="logout-btn" onClick={logout}>
            Deconectare
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <h1>
            {current ? `${current.icon} ${current.label}` : "Admin"}
          </h1>
        </header>
        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}
