import { useState, useEffect } from "react";

export function useUIMode() {
  const [isAdvanced, setIsAdvanced] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("pos_ui_mode");
    if (saved === "advanced") {
      setIsAdvanced(true);
    }
  }, []);

  const toggleAdvanced = (advanced: boolean) => {
    setIsAdvanced(advanced);
    localStorage.setItem("pos_ui_mode", advanced ? "advanced" : "simple");
  };

  return { isAdvanced, toggleAdvanced };
}
