import React, { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => localStorage.getItem('civiccare_theme') === 'dark');
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('civiccare_hc') === 'true');
  const [textScale, setTextScale] = useState(() => localStorage.getItem('civiccare_text_scale') || 'md');
  const [lowBandwidth, setLowBandwidth] = useState(() => localStorage.getItem('civiccare_low_bw') === 'true');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.classList.toggle('high-contrast', highContrast);
    root.classList.remove('text-scale-sm', 'text-scale-md', 'text-scale-lg', 'text-scale-xl');
    root.classList.add(`text-scale-${textScale}`);
    localStorage.setItem('civiccare_theme', dark ? 'dark' : 'light');
    localStorage.setItem('civiccare_hc', String(highContrast));
    localStorage.setItem('civiccare_text_scale', textScale);
    localStorage.setItem('civiccare_low_bw', String(lowBandwidth));
  }, [dark, highContrast, textScale, lowBandwidth]);

  return (
    <ThemeContext.Provider
      value={{
        dark,
        toggleDark: () => setDark((d) => !d),
        highContrast,
        toggleHighContrast: () => setHighContrast((h) => !h),
        textScale,
        setTextScale,
        lowBandwidth,
        toggleLowBandwidth: () => setLowBandwidth((b) => !b),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

