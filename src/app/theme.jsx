import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);
export const useTheme = () => useContext(ThemeContext);

const KEY = "theme";
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => (/dark|true/.test(saved()) ? "dark" : /light|false/.test(saved()) ? "light" : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch { /* private browsing: the choice lasts for this visit */ }
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) }}>{children}</ThemeContext.Provider>;
}
