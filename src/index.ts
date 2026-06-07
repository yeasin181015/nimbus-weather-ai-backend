import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const API_BASE = process.env.WEATHER_API_BASE || "https://api.weather-ai.co";
const API_KEY = process.env.WEATHER_API_KEY;

if (!API_KEY) {
  console.error("WEATHER_API_KEY is not set in .env");
  process.exit(1);
}

app.use(cors());
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const authHeader = { Authorization: `Bearer ${API_KEY}` };

async function forwardJson(
  path: string,
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const qs = new URLSearchParams(req.query as Record<string, string>).toString();
    const url = `${API_BASE}${path}${qs ? `?${qs}` : ""}`;
    const upstream = await fetch(url, { headers: authHeader });
    const text = await upstream.text();
    res.status(upstream.status);
    const ct = upstream.headers.get("content-type");
    if (ct) res.setHeader("content-type", ct);
    res.send(text);
  } catch (err) {
    next(err);
  }
}

app.get("/", (_req, res) => {
  res.json({
    name: "weather-ai proxy",
    endpoints: [
      "/api/weather",
      "/api/hourly",
      "/api/daily",
      "/api/weather-geo",
      "/api/usage",
      "/api/geocode",
      "/api/reverse-geocode",
      "/api/trees/quota",
      "/api/trees/history",
      "POST /api/trees/analyze",
    ],
  });
});

app.get("/api/weather", (req, res, next) => forwardJson("/v1/weather", req, res, next));
app.get("/api/hourly", (req, res, next) => forwardJson("/v1/hourly", req, res, next));
app.get("/api/daily", (req, res, next) => forwardJson("/v1/daily", req, res, next));
app.get("/api/current", (req, res, next) => forwardJson("/v1/current", req, res, next));
app.get("/api/weather-geo", (req, res, next) => forwardJson("/v1/weather-geo", req, res, next));
app.get("/api/usage", (req, res, next) => forwardJson("/v1/usage", req, res, next));
app.get("/api/trees/quota", (req, res, next) => forwardJson("/v1/trees/quota", req, res, next));
app.get("/api/trees/history", (req, res, next) => forwardJson("/v1/trees/history", req, res, next));

app.post(
  "/api/trees/analyze",
  upload.single("image"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "image file is required" });
        return;
      }
      const form = new FormData();
      const blob = new Blob([new Uint8Array(req.file.buffer)], {
        type: req.file.mimetype,
      });
      form.append("image", blob, req.file.originalname);
      for (const [k, v] of Object.entries(req.body || {})) {
        if (typeof v === "string") form.append(k, v);
      }
      const upstream = await fetch(`${API_BASE}/v1/trees/analyze`, {
        method: "POST",
        headers: authHeader,
        body: form,
      });
      const text = await upstream.text();
      res.status(upstream.status);
      const ct = upstream.headers.get("content-type");
      if (ct) res.setHeader("content-type", ct);
      res.send(text);
    } catch (err) {
      next(err);
    }
  }
);

app.get("/api/geocode", async (req, res, next) => {
  try {
    const q = (req.query.q as string)?.trim();
    if (!q) {
      res.status(400).json({ error: "q is required" });
      return;
    }
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`;
    const upstream = await fetch(url, {
      headers: { "User-Agent": "weather-ai-demo/1.0" },
    });
    const data = (await upstream.json()) as Array<Record<string, unknown>>;
    const results = data.map((r) => ({
      name: r.display_name as string,
      lat: parseFloat(r.lat as string),
      lon: parseFloat(r.lon as string),
    }));
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

app.get("/api/reverse-geocode", async (req, res, next) => {
  try {
    const lat = req.query.lat;
    const lon = req.query.lon;
    if (!lat || !lon) {
      res.status(400).json({ error: "lat and lon are required" });
      return;
    }
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`;
    const upstream = await fetch(url, {
      headers: { "User-Agent": "weather-ai-demo/1.0" },
    });
    const data = (await upstream.json()) as Record<string, unknown>;
    const addr = (data.address as Record<string, string> | undefined) || {};
    const label =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.county ||
      addr.state ||
      (data.display_name as string)?.split(",")[0] ||
      "My location";
    res.json({
      label,
      country: addr.country_code?.toUpperCase(),
      full: data.display_name,
    });
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({
    error: "proxy error",
    message: err instanceof Error ? err.message : String(err),
  });
});

app.listen(PORT, () => {
  console.log(`Weather-AI proxy running on http://localhost:${PORT}`);
});
