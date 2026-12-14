import { Router } from "express";
import { prometheusSink } from "../services/prometheusSink.js";

export const metricsRouter = Router();

metricsRouter.get("/metrics", (req, res) => {
  const configuredToken = process.env.METRICS_AUTH_TOKEN?.trim();
  if (configuredToken) {
    const authHeader = req.header("Authorization");
    if (authHeader !== `Bearer ${configuredToken}`) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
  }

  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(prometheusSink.render());
});
