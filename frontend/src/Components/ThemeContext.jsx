import React, { createContext, useEffect, useState, useContext } from "react";
import UserContext from "../Context/UserContext";
// import UserContext from "../Context/UserContext";

const ThemeContext = createContext();

const defaultTheme = {
  name: "",
  logo: "",
  font: "poppins",
  colors: {
    background: "#2A1E5C",
    primary: "#7B1E3A",
    secondary: "#E3B04B",
    tertiary: "#FDF3DC",
  },
};

// Apply theme to CSS
const applyThemeToCSS = (theme) => {
  if (!theme?.colors) return;

  document.documentElement.style.setProperty("--font", theme.font);
  document.documentElement.style.setProperty("--background-color", theme.colors.background);
  document.documentElement.style.setProperty("--primary-color", theme.colors.primary);
  document.documentElement.style.setProperty("--secondary-color", theme.colors.secondary);
  document.documentElement.style.setProperty("--tertiary-color", theme.colors.tertiary);
};

export const ThemeProvider = ({ children }) => {
  const { user, loading } = useContext(UserContext); // ⬅ WAIT FOR USER
  const [theme, setTheme] = useState(defaultTheme);

  // Build theme from userData
  const buildThemeFromUser = (user) => {
    if (!user) return defaultTheme;

    return {
      name: user.tenant_app_name || user.tenant_name || "",
      logo: user.tenant_app_logo?.[0] || user.tenant_app_logo || "",
      font: user.tenant_app_font || "poppins",
      colors: {
        background:
          user.tenant_app_themes?.background ||
          user.tenant_app_themes?.backgroundColor ||
          defaultTheme.colors.background,

        primary:
          user.tenant_app_themes?.primary ||
          user.tenant_app_themes?.primaryColor ||
          defaultTheme.colors.primary,

        secondary:
          user.tenant_app_themes?.secondary ||
          user.tenant_app_themes?.secondaryColor ||
          defaultTheme.colors.secondary,

        tertiary:
          user.tenant_app_themes?.tertiary ||
          user.tenant_app_themes?.tertiaryColor ||
          defaultTheme.colors.tertiary,
      },
    };
  };

  // 🟡 WAIT FOR USER TO LOAD & UPDATE THEME
  useEffect(() => {
    if (loading) return; // ⬅ Prevent default theme until user loaded

    const newTheme = buildThemeFromUser(user);
    setTheme(newTheme);
    applyThemeToCSS(newTheme);
  }, [loading, user]);

  // Allow manual updates (like customization screen)
  const updateTheme = (newTheme) => {
    const merged = { ...theme, ...newTheme };
    setTheme(merged);
    applyThemeToCSS(merged);
  };

  return (
    <ThemeContext.Provider value={{ theme, updateTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
