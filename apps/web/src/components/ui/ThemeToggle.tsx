import { Sun, Moon } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export const ThemeToggle = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className="btn theme-toggle"
      onClick={toggleTheme}
      aria-label="Changer le thème"
      title={theme === "light" ? "Passer au mode sombre" : "Passer au mode clair"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 12px",
        cursor: "pointer",
        fontWeight: 600,
      }}
    >
      {theme === "light" ? (
        <>
          <Moon size={13} />
          <span>Mode Sombre</span>
        </>
      ) : (
        <>
          <Sun size={13} />
          <span>Mode Clair</span>
        </>
      )}
    </button>
  );
};

export default ThemeToggle;
