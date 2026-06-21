# ai-voice-agent-demo

> A ready-to-run webhook + tool server for AI voice agents (VAPI / Retell style). It receives a voice agent's function calls, runs the matching backend tool, and returns a structured result the agent can speak — `checkAvailability`, `bookAppointment`, and `lookupOrder`, backed by in-memory mock data.

When you build a phone/voice agent on a platform like **VAPI** or **Retell**, the platform handles speech-to-text and text-to-speech, but *your* server has to do the actual work: check a calendar, book a slot, look up an order. This repo is that server — clean, documented, and runnable in seconds with `npm install && npm start`. No API keys required.

## What it does

The voice platform converts a caller's intent into a JSON "function call" and POSTs it to `/webhook`. This server:

1. **Normalizes** the payload (it accepts both VAPI and Retell/simple shapes).
2. **Dispatches** to the right tool in `tools.js`.
3. **Returns** a structured, speakable result — including friendly errors so the agent never gets a crash.

### Included tools

| Tool | Arguments | Returns |
|------|-----------|---------|
| `checkAvailability` | `date` (YYYY-MM-DD) | open time slots for that date |
| `bookAppointment` | `date`, `time`, `name` | confirmation id; refuses double-booking |
| `lookupOrder` | `orderId` (e.g. `ORD-1001`) | order status, ETA, item count |

## Architecture / flow

```mermaid
sequenceDiagram
    participant C as Caller
    participant V as Voice Platform<br/>(VAPI / Retell)
    participant S as This Server (/webhook)
    participant T as tools.js (mock data)
    C->>V: "Do you have anything on July 1st?"
    V->>S: POST /webhook { name, args }
    S->>T: checkAvailability({ date })
    T-->>S: { available: true, slots: [...] }
    S-->>V: JSON result
    V->>C: "Yes — 9am, 10:30, or 2pm."
```

- **`server.js`** — Express app, `/webhook` route, payload normalization, dispatch.
- **`tools.js`** — the tool implementations + an in-memory mock datastore.
- **`vapi-config.example.json`** — sample assistant + function-schema config showing how a VAPI/Retell agent declares and calls these tools.
- **`test/smoke.test.js`** — dependency-free tests for the tools and webhook.

## Setup & run

Requires **Node.js 18+**.

```bash
# 1. Clone and enter
git clone https://github.com/haideraliafzal/ai-voice-agent-demo.git
cd ai-voice-agent-demo

# 2. Install
npm install

# 3. (optional) configure the port
cp .env.example .env

# 4. Start the server
npm start          # -> http://localhost:3000

# 5. Run the tests
npm test
```

## Try it locally

**Simple / Retell-style call:**

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{ "name": "checkAvailability", "args": { "date": "2026-07-01" } }'
```

```json
{ "date": "2026-07-01", "available": true, "slots": ["09:00", "10:30", "14:00"] }
```

**Book an appointment:**

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{ "name": "bookAppointment", "args": { "date": "2026-07-01", "time": "09:00", "name": "Alex Doe" } }'
```

```json
{ "booked": true, "confirmationId": "APT-0001", "date": "2026-07-01", "time": "09:00", "name": "Alex Doe" }
```

**VAPI-style `tool-calls` payload:**

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{
        "message": {
          "type": "tool-calls",
          "toolCalls": [
            { "id": "call_1", "function": { "name": "lookupOrder", "arguments": { "orderId": "ORD-1001" } } }
          ]
        }
      }'
```

```json
{ "results": [ { "toolCallId": "call_1", "result": { "found": true, "orderId": "ORD-1001", "status": "shipped", "eta": "2026-07-04", "items": 2 } } ] }
```

## Connecting a real voice platform

Voice platforms need a **public HTTPS URL**. For local development, expose your server with a tunnel:

```bash
# Example with ngrok (any tunnel works)
ngrok http 3000
# -> https://<random>.ngrok-free.app
```

Then in your VAPI/Retell assistant:

1. Set the server/webhook URL to `https://<your-tunnel>/webhook`.
2. Register the functions from `vapi-config.example.json` (names + parameter schemas).
3. Call your agent and watch requests hit this server's console logs.

## Tech stack

- **Node.js 18+**
- **[Express](https://expressjs.com/)** — HTTP server & routing
- Built-in `assert` + `http` for tests (no test framework dependency)
- Compatible with **VAPI** and **Retell** function-calling payloads

---

Built by Haider Ali Afzal — https://www.haideraliafzal.com
