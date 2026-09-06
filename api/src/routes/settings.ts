import { Router } from "express";
import { container } from "../bootstrap/index.js";
import { requireAuth } from "../middleware/auth.js";

export const settingsRouter = Router();

// Only allow authenticated users
settingsRouter.use(requireAuth);

settingsRouter.get("/", async (_req, res) => {
  try {
    const settings = await container.persistence.settingsRepository.getAll();
    if (typeof settings.github_pat === "string") {
      settings.github_pat = "************************";
    }
    res.json(settings);
  } catch (error) {
    console.error("[SettingsRouter] Error getting settings:", error);
    res.status(500).json({ error: "Failed to get settings" });
  }
});

settingsRouter.put("/", async (req, res) => {
  try {
    const updates = req.body;
    if (typeof updates !== "object" || updates === null) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }

    // Ignore placeholder updates (if frontend accidentally sends it)
    if (updates.github_pat === "************************") {
      delete updates.github_pat;
    }

    for (const [key, value] of Object.entries(updates)) {
      await container.persistence.settingsRepository.set(key, value);
    }
    
    // Fetch all updated settings
    const settings = await container.persistence.settingsRepository.getAll();
    if (typeof settings.github_pat === "string") {
      settings.github_pat = "************************";
    }
    res.json(settings);
  } catch (error) {
    console.error("[SettingsRouter] Error updating settings:", error);
    res.status(500).json({ error: "Failed to update settings" });
  }
});
