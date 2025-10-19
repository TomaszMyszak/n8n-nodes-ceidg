# n8n-nodes-ceidg · CEIDG for n8n

![n8n](https://img.shields.io/badge/n8n-community%20node-FF6D5A?logo=n8n&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-000000.svg)
![Status](https://img.shields.io/badge/status-beta-yellow)

> Community node for **n8n** that fetches **newly registered businesses from CEIDG** (Biznes.gov.pl Data Warehouse) and outputs flat, database‑ready records (PostgreSQL / MSSQL / Oracle).
>
> **Auth:** HTTP Header Auth → `Authorization: Bearer {{$env.CEIDG_JWT}}`  
> **Endpoint:** `https://dane.biznes.gov.pl/api/ceidg/v2/firmy`

---

## ✨ Features

- 🔎 REST API v2 integration (Biznes.gov.pl / CEIDG)
- 🗓️ Date filters (`Date From` / `Date To`) – ISO 8601
- 🔀 Toggle date field: **start** (`data_rozpoczecia_*`) or **entry** (`data_wpisu_*`)
- 📌 Status filter (e.g. `AKTYWNY`)
- 📚 Pagination (`Return All`) or `Limit`
- 🧱 Flat mapping for SQL inserts (or **Raw** passthrough)

---

## 📁 Project Structure

```text
n8n-nodes-ceidg/
├─ package.json
├─ tsconfig.json
├─ README.md
└─ nodes/
   └─ Ceidg/
      ├─ CEIDG.node.ts
      └─ GenericFunctions.ts
```

> Tip: open the folder in **VS Code**; the Markdown preview (`Ctrl+Shift+V`) renders this README beautifully.

---

## ✅ Requirements

- **n8n** (≥ 0.223.x recommended, Community Nodes enabled)
- **Node.js ≥ 18** (for local build)
- Valid **CEIDG/Biznes.gov.pl JWT**

---

## ⚙️ Installation

### Local (dev)

```bash
git clone https://example.com/your-repo.git n8n-nodes-ceidg
cd n8n-nodes-ceidg
npm i
npm run build
```

Start n8n with this extension:

```bash
# Linux/macOS
export N8N_CUSTOM_EXTENSIONS="$(pwd)/dist"
export CEIDG_JWT="PASTE_YOUR_TOKEN_HERE"
n8n start
```

### Docker

```yaml
services:
  n8n:
    image: n8nio/n8n:latest
    environment:
      - N8N_CUSTOM_EXTENSIONS=/data/custom/ceidg/dist
      - CEIDG_JWT=PASTE_YOUR_TOKEN_HERE
    volumes:
      - ./n8n-nodes-ceidg:/data/custom/ceidg
      - n8n_data:/home/node/.n8n
    ports:
      - "5678:5678"
volumes:
  n8n_data:
```

Build once before starting the container:

```bash
cd n8n-nodes-ceidg
npm i && npm run build
docker compose up -d
```

---

## 🔐 Credentials (in n8n)

Create **HTTP Header Auth** credentials:

- **Header Name**: `Authorization`  
- **Value**: `Bearer {{$env.CEIDG_JWT}}`

This way your token stays in env, not in workflows.

---

## 🧩 Using the Node

1. Add **CEIDG** node on the canvas.
2. Select **HTTP Header Auth** credentials you created.
3. Set:
   - **Resource** = `Companies`
   - **Operation** = `Get Many`
   - **Date From / Date To** (or keep defaults ~ last 48h)
   - **Return All** = `true` (auto pagination) **or** `false` + `Limit`
   - *(Optional)* `Additional Fields → Use Rozpoczecia (start) Dates` or `Raw Response`

Connect directly to **Postgres / MSSQL / Oracle** nodes for inserts.

---

## 🧾 Output Shape (mapped)

```jsonc
{
  "ceidg_id": "string",
  "nip": "string|null",
  "regon": "string|null",
  "nazwa": "string|null",
  "status": "string|null",
  "pkd_glowny": "string|null",
  "adres_ulica": "string|null",
  "adres_miasto": "string|null",
  "adres_kod": "string|null",
  "adres_woj": "string|null",
  "data_rozpoczecia": "YYYY-MM-DD|null",
  "data_wpisu": "YYYY-MM-DDTHH:MM:SSZ|null",
  "zrodlo_json": { /* raw CEIDG object */ }
}
```

Switch **Raw Response** on to get untouched API objects.

---

## 🗄️ Example: Staging + Upsert (PostgreSQL)

**DDL (run once):**

```sql
CREATE TABLE IF NOT EXISTS ceidg_new_stg (
  ceidg_id          text PRIMARY KEY,
  nip               text,
  regon             text,
  nazwa             text,
  status            text,
  pkd_glowny        text,
  adres_ulica       text,
  adres_miasto      text,
  adres_kod         text,
  adres_woj         text,
  data_rozpoczecia  date,
  data_wpisu        timestamp,
  zrodlo_json       jsonb,
  inserted_at       timestamp default now()
);

CREATE TABLE IF NOT EXISTS ceidg_firmy (
  ceidg_id          text PRIMARY KEY,
  nip               text,
  regon             text,
  nazwa             text,
  status            text,
  pkd_glowny        text,
  adres_ulica       text,
  adres_miasto      text,
  adres_kod         text,
  adres_woj         text,
  data_rozpoczecia  date,
  data_wpisu        timestamp,
  updated_at        timestamp default now()
);
```

**Upsert query:**

```sql
INSERT INTO ceidg_firmy AS t
(ceidg_id, nip, regon, nazwa, status, pkd_glowny, adres_ulica, adres_miasto, adres_kod, adres_woj, data_rozpoczecia, data_wpisu, updated_at)
SELECT ceidg_id, nip, regon, nazwa, status, pkd_glowny, adres_ulica, adres_miasto, adres_kod, adres_woj, data_rozpoczecia, data_wpisu, now()
FROM ceidg_new_stg s
ON CONFLICT (ceidg_id) DO UPDATE
SET nip = EXCLUDED.nip,
    regon = EXCLUDED.regon,
    nazwa = EXCLUDED.nazwa,
    status = EXCLUDED.status,
    pkd_glowny = EXCLUDED.pkd_glowny,
    adres_ulica = EXCLUDED.adres_ulica,
    adres_miasto = EXCLUDED.adres_miasto,
    adres_kod = EXCLUDED.adres_kod,
    adres_woj = EXCLUDED.adres_woj,
    data_rozpoczecia = EXCLUDED.data_rozpoczecia,
    data_wpisu = EXCLUDED.data_wpisu,
    updated_at = now();
```

---

## 🧪 Troubleshooting

- **Unknown node / red triangles** → ensure `N8N_CUSTOM_EXTENSIONS` points to the built `dist` and restart n8n.
- **401/403** → verify `CEIDG_JWT` and `Authorization: Bearer …` header.
- **No data** → check date range and status; switch to `data_wpisu_od/do` via the toggle.
- **429 / rate limits** → schedule less frequently or add delay between requests.

---

## 🧭 Compatibility

- Built with **n8n Nodes API v1**  
- Tested on n8n **0.223.x** and newer

---

## 📜 License

**MIT** © cerbIT / Tomasz.  
Not an official Biznes.gov.pl/CEIDG product. Use under API ToS & limits.
