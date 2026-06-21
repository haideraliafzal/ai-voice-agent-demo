/**
 * server.js
 * ---------
 * A webhook + tool server for AI voice agents (VAPI / Retell style).
 *
 * A hosted voice platform turns a caller's speech into a "function call" and
 * POSTs it to your server. This server dispatches that call to the matching
 * tool in `tools.js`, then returns a structured result the platform speaks
 * back to the caller.
 *
 * It accepts two common payload shapes and replies in the matching format:
 *   1. VAPI    — { message: { type: 'tool-calls', toolCalls: [...] } }
 *   2. Retell / simple — { name, args }   (one tool call per request)
 *
 * No API keys are needed to run this locally.
 */

'use strict';

const express = require('express');
const { toolRegistry } = require('./tools');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

/**
 * Run a single named tool with the given arguments.
 * Returns the tool result, or an error object for unknown tools.
 */
function runTool(name, args) {
  const tool = toolRegistry[name];
  if (typeof tool !== 'function') {
    return { error: `Unknown tool '${name}'.` };
  }
  try {
    return tool(args || {});
  } catch (err) {
    // Never let a tool crash the webhook — return a speakable error instead.
    return { error: `Tool '${name}' failed: ${err.message}` };
  }
}

/** Health check — useful for tunnels and uptime monitors. */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', tools: Object.keys(toolRegistry) });
});

/** Friendly root so hitting the URL in a browser explains the server. */
app.get('/', (_req, res) => {
  res.json({
    name: 'ai-voice-agent-demo',
    message: 'POST a tool call to /webhook. See README for payload examples.',
    tools: Object.keys(toolRegistry),
  });
});

/**
 * Main webhook. Normalizes the incoming payload, runs the tool(s), and
 * responds in the shape the calling platform expects.
 */
app.post('/webhook', (req, res) => {
  const body = req.body || {};

  // --- Shape 1: VAPI tool-calls message (can contain multiple calls) ---
  if (body.message && Array.isArray(body.message.toolCalls)) {
    const results = body.message.toolCalls.map((call) => {
      const name = call.function?.name;
      // VAPI sends arguments as an object (or sometimes a JSON string).
      let args = call.function?.arguments ?? {};
      if (typeof args === 'string') {
        try {
          args = JSON.parse(args);
        } catch {
          args = {};
        }
      }
      console.log(`[webhook] VAPI tool call: ${name}`, args);
      return { toolCallId: call.id, result: runTool(name, args) };
    });
    return res.json({ results });
  }

  // --- Shape 2: Retell / simple single tool call ---
  const name = body.name;
  const args = body.args || body.arguments || {};
  if (name) {
    console.log(`[webhook] tool call: ${name}`, args);
    return res.json(runTool(name, args));
  }

  // --- Unrecognized payload ---
  return res.status(400).json({
    error:
      "Could not find a tool call. Send either a VAPI 'message.toolCalls' " +
      "payload or a simple { name, args } body.",
  });
});

// Only listen when run directly (so tests can import `app` without binding a port).
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`AI voice agent webhook listening on http://localhost:${PORT}`);
    console.log(`Tools available: ${Object.keys(toolRegistry).join(', ')}`);
  });
}

module.exports = app;
