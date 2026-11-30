# BizMind AI — Multi-Model Business Intelligence, Predictive Analytics & Multi-Agent Decision Platform

BizMind AI is an enterprise-grade full-stack Generative AI business intelligence and decision-governance SaaS platform built for **CSB312 (Generative AI Foundations — CA4 Final Project)**. It converts raw business datasets (CSV, XLSX, JSON, PDF) into deterministic metrics, read-only NL2SQL charts, statistical forecasts, root-cause diagnostics, What-If & Monte Carlo simulations, and rule-validated executive decisions across a **13-stage traceable pipeline**.

---

## Key Capabilities
- **20 Enterprise Modules & 43 Frontend Views** (`src/views/*`, `src/App.tsx`): Landing, Auth & Onboarding, Workspace Selector (explicitly labeled **Demo Workspace** + clean **Live Workspaces**), Executive Command Center, Data Hub (Upload/Preview/Quality & Rollback), 6 Analytics Suites, Ask BizMind NL2SQL, ML Forecasting & Anomaly Detection, What-If & 1,000-trial Monte Carlo Simulator, Multi-Model AI Lab & Comparison Benchmark, 14-Agent Orchestration & Live SSE Monitor, Interactive **CA4 10-Scenario Evaluation Suite**, Decision Governance, Multi-Format Reports (CSV/XLSX/Print PDF), RBAC Team Controls, Token Budget Metering, and Immutable Audit Logs.
- **5 Server-Controlled AI Provider Adapters** (`server/aiGateway.ts`):
  1. Google Gemini (`@google/genai`: `gemini-4-hydrogen`, `gemini-3.1-flash-lite`)
  2. Groq (`llama-3.3-70b-versatile`)
  3. OpenRouter (`meta-llama/llama-3.3-70b-instruct:free`)
  4. Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`)
  5. Ollama Local Self-Hosted (`llama3.2`, `qwen2.5`)
- **13-Stage End-to-End Traceable Pipeline**:
  `USER INPUT -> PREPROCESSING -> MODEL SELECTION -> PROMPT ENGINEERING -> LLM PROCESSING -> STRUCTURED OUTPUT -> SCHEMA VALIDATION -> MULTI-MODEL VERIFICATION -> BUSINESS RULES -> AUTHORIZATION -> DATABASE / ACTION -> AUDIT LOG -> FRONTEND CONFIRMATION`
- **Security & Cost Controls**:
  - Zero API keys in frontend code; server-side gateway only.
  - `scrypt` password hashing + HMAC-SHA256 Bearer session tokens stored only in JS memory.
  - Prompt injection fence (`<untrusted_data>`), PII redaction, read-only SQL validation (blocks `DROP`, `DELETE`, `UPDATE`, `ALTER`, multi-statement `;`), per-workspace USD AI budget enforcement, and RBAC route guards.

---

## Quick Start (Local / ByteXL Nimbus)

1. **Configure Environment**
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (and optionally `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`, `OLLAMA_BASE_URL`, `AUTH_SECRET`).
2. **Install & Run Full-Stack Server (Port 3000)**
   ```bash
   npm install
   npm run dev
   ```
   Or build and run production bundle:
   ```bash
   npm run build
   npm start
   ```
3. **Optional Python FastAPI ML Sidecar / Docker Compose**
   ```bash
   docker-compose up --build
   ```

## Verification & Automated Tests
Run the end-to-end API & CA4 10-scenario verification script while the server is running:
```bash
npx tsx tests/verify_ca4.ts
```
