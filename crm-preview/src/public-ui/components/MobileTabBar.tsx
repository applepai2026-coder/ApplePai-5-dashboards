import { NavLink } from "react-router-dom";
import { Home, Scissors, Sparkles, ShoppingBag, User } from "lucide-react";

const tabs = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/services", label: "Services", icon: Scissors, end: false },
  { to: "/styles", label: "Styles", icon: Sparkles, end: false },
  { to: "/products", label: "Store", icon: ShoppingBag, end: false },
  { to: "/account", label: "Account", icon: User, end: false },
] as const;

export function MobileTabBar() {
  return (
    <nav aria-label="Salon navigation" className="fixed inset-x-0 bottom-0 z-40 glass-footer pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5 items-center px-1 py-1.5">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex justify-center">
            <NavLink
              to={to}
              end={end}
              className="flex flex-col items-center justify-center">
              <Icon aria-hidden="true" size={20} />
              <span>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
