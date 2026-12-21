import express from "express";
import { neon } from "@neondatabase/serverless";

const app = express();
app.use(express.json());

const sql = neon(process.env.DATABASE_URL);
const INGEST_KEY = process.env.INGEST_KEY;
const READ_KEY = process.env.READ_KEY;

// read er jonno key header e ba ?key=... diye deya jay
const readKey = (req) => req.header("x-api-key") || req.query.key;

app.get("/", (req, res) => {
  res.send("XIoT backend running");
});

app.post("/api/telemetry", async (req, res) => {
  if (!INGEST_KEY || req.header("x-api-key") !== INGEST_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const {
      device_id = "esp32_01",
      temperature, humidity, mq2, mq135, ldr, pir, sound,
    } = req.body ?? {};

    const [row] = await sql`
      INSERT INTO telemetry (device_id, temperature, humidity, mq2, mq135, ldr, pir, sound)
      VALUES (
        ${String(device_id)},
        ${temperature ?? null},
        ${humidity ?? null},
        ${mq2 ?? null},
        ${mq135 ?? null},
        ${ldr === undefined ? null : Boolean(ldr)},
        ${pir === undefined ? null : Boolean(pir)},
        ${sound === undefined ? null : Boolean(sound)}
      )
      RETURNING *
    `;
    res.status(201).json({ ok: true, data: row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
});

app.get("/api/telemetry/latest", async (req, res) => {
  if (!READ_KEY || readKey(req) !== READ_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const deviceId = String(req.query.device_id || "esp32_01");
    const [row] = await sql`
      SELECT * FROM telemetry
      WHERE device_id = ${deviceId}
      ORDER BY received_at DESC
      LIMIT 1
    `;
    if (!row) return res.status(404).json({ error: "No telemetry found" });
    res.json(row);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
});

app.get("/api/telemetry/history", async (req, res) => {
  if (!READ_KEY || readKey(req) !== READ_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const deviceId = String(req.query.device_id || "esp32_01");
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);
    const rows = await sql`
      SELECT * FROM telemetry
      WHERE device_id = ${deviceId}
      ORDER BY received_at DESC
      LIMIT ${limit}
    `;
    res.json({ device_id: deviceId, count: rows.length, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
});

export default app;
