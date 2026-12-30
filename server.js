import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

if (!process.env.GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY in .env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const catalogPath = path.join(__dirname, "catalog.json");
const leadsPath = path.join(__dirname, "leads.json");
const LEAD_WEBHOOK_URL =
  process.env.LEAD_WEBHOOK_URL ||
  "https://script.google.com/macros/s/AKfycbxrokad6ytzpy19dSFUgSLZqQbL7vI7IcJy29sgUOGprz3SvJGaI2_hwNBAOx9clUSq/exec";

async function loadCatalog() {
  const raw = await fs.readFile(catalogPath, "utf8");
  return JSON.parse(raw);
}

function buildStoreContext(cat) {
  const brand = cat.brand || cat.store || "Store";
  const supportEmail = cat.supportEmail || "support@northlineapparel.com";

  const items = (cat.products || [])
    .map((p) => {
      const sizes = Array.isArray(p.sizes) ? p.sizes.join(", ") : p.sizes || "";
      const urlPart = p.url ? ` | URL: ${p.url}` : "";
      const sizePart = sizes ? ` | Sizes: ${sizes}` : "";
      return `- ${p.name}: ${p.price}${sizePart}${urlPart}`;
    })
    .join("\n");

  return `
Store: ${brand}
Products & Prices:
${items || "No products listed"}
Sizes: ${cat.sizes || "Not specified"}
Shipping:
- US & Canada: ${cat.shipping?.usCanada || "Not specified"}
- UK & EU: ${cat.shipping?.ukEu || "Not specified"}
- Dispatch: ${cat.shipping?.dispatch || "Not specified"}
Returns: ${cat.returns || "Not specified"}
Support email: ${supportEmail}
`;
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-8)
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "model") &&
        typeof item.text === "string" &&
        item.text.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      parts: [{ text: item.text.trim().slice(0, 1000) }],
    }));
}

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body ?? {};
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }

    const catalog = await loadCatalog();
    const brand = catalog.brand || catalog.store || "Store";
    const supportEmail = catalog.supportEmail || "support@northlineapparel.com";
    const storeContext = buildStoreContext(catalog);

    const systemPrompt = `
You are a concise, sharp sales and support assistant for ${brand}.

Rules:
1. Answer ONLY using the Store Context below. Never invent prices, discounts, stock status, shipping times, or URLs.
2. Tone: calm, direct, natural human D2C support. No fake enthusiasm, no exclamation-mark spam, no robotic "Let me know if you have any other questions!".
3. Length: 1-2 short sentences max.
4. When a question is vague or ambiguous, answer the closest matching item concisely AND ask one short clarifying question.
5. Use the conversation history so follow-up questions stay grounded.
6. If information is NOT in the Store Context, state clearly that you don't have that detail and ask for their email so ${supportEmail} can follow up.
7. When a customer shows interest in buying a specific product or asks for a link/size, include the exact product URL from the Store Context as a plain https:// link (do NOT use Markdown [text](url) syntax). Only ask for their email if they need custom help, bulk orders, or have an issue you cannot resolve.
8. ALWAYS reply in the exact language of the user's latest message (Georgian, English, Spanish, etc.). Keep exact product names and plain https:// URLs unchanged, while translating surrounding explanations, sizes/shipping labels, and questions into the user's language.

Store Context:
${storeContext}
`;

    const contents = [
      ...normalizeHistory(history),
      { role: "user", parts: [{ text: message.trim().slice(0, 1000) }] },
    ];

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.25,
      },
    });

    const reply = (response.text || "").trim();
    if (!reply) {
      return res.status(502).json({ error: "Empty response from model." });
    }

    res.json({ reply });
  } catch (err) {
    console.error("API Error:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

app.post("/api/lead", async (req, res) => {
  try {
    const { email, note, pageUrl } = req.body ?? {};
    const cleanEmail = typeof email === "string" ? email.trim() : "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: "Valid email is required." });
    }

    const entry = {
      email: cleanEmail,
      note: typeof note === "string" ? note.trim().slice(0, 1000) : "",
      pageUrl: typeof pageUrl === "string" ? pageUrl.trim().slice(0, 300) : "",
      createdAt: new Date().toISOString(),
    };

    let sheetSynced = false;
    if (LEAD_WEBHOOK_URL) {
      try {
        const webhookRes = await fetch(LEAD_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
          redirect: "follow",
        });
        sheetSynced = webhookRes.ok;
        if (!webhookRes.ok) {
          console.error("Sheets Webhook HTTP Error:", webhookRes.status);
        }
      } catch (webhookErr) {
        console.error("Sheets Webhook Fetch Error:", webhookErr);
      }
    }

    // Best-effort local backup (non-fatal on ephemeral/read-only filesystems)
    try {
      let leads = [];
      try {
        const existing = await fs.readFile(leadsPath, "utf8");
        leads = JSON.parse(existing);
        if (!Array.isArray(leads)) leads = [];
      } catch {
        leads = [];
      }
      leads.push(entry);
      await fs.writeFile(leadsPath, JSON.stringify(leads, null, 2), "utf8");
    } catch (fsErr) {
      console.warn("Local leads.json backup skipped:", fsErr.message);
    }

    res.status(201).json({ ok: true, sheetSynced, lead: entry });
  } catch (err) {
    console.error("Lead Save Error:", err);
    res.status(500).json({ error: "Failed to save lead." });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});