# ReAct agent (TypeScript)

A small **Reason → Act → Observe** loop agent: the model proposes a thought, a tool call, and a tool input; the runtime runs the tool and feeds the **Observation** back until the model prints **`FINAL ANSWER: ...`**.

## Setup

```bash
cd ReAct
npm install
```

## Configuration

Variables are read from the environment. **`reactAgent.ts` loads a `.env` file** from the current working directory (via [`dotenv`](https://github.com/motdotla/dotenv)), so you can keep secrets out of the shell.

1. Copy `.env.example` to `.env` if you do not already have `.env`.
2. Set your key in `.env`:

```env
OPENAI_API_KEY=sk-...
```

Run commands like `npm run example` from the **project root** so Node finds `.env` next to `package.json`. `.env` is listed in `.gitignore` so it is not committed.

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | API key for an OpenAI-compatible Chat Completions API |
| `OPENAI_BASE_URL` | No | Default: `https://api.openai.com/v1` |
| `OPENAI_MODEL` | No | Default: `gpt-4o-mini` |

You can still set variables in the shell instead of (or to override) `.env`. On Windows PowerShell:

```powershell
$env:OPENAI_API_KEY = "sk-..."
```

On macOS/Linux:

```bash
export OPENAI_API_KEY="sk-..."
```

## How to test it

### 1. Run the included example (quickest)

This calls `runAgent` with a query that should use the built-in `calculator` tool:

```bash
npm run example
```

You should see the final **answer** and a **steps** array (thought, action, action input, observation per tool turn).

### 2. Build and import from your own script

```bash
npm run build
```

```ts
// my-test.mjs (run with: node my-test.mjs)
import { runAgent } from "./dist/reactAgent.js";

const { answer, steps } = await runAgent(
  "What is (12 + 8) * 3? Use the calculator tool only, then give the numeric FINAL ANSWER."
);

console.log("Answer:", answer);
console.log("Steps:", JSON.stringify(steps, null, 2));
```

### 3. One-off with `tsx` (no separate file)

From the project root, with `OPENAI_API_KEY` set:

```bash
npx tsx -e "import { runAgent } from './src/reactAgent.ts'; const r = await runAgent('Echo hello using the echo tool, then FINAL ANSWER with what you heard.'); console.log(JSON.stringify(r, null, 2));"
```

### 4. Custom tools

Register tools **before** calling `runAgent` (the system prompt lists tools at run time):

```ts
import { registerTool } from "./src/tools.ts";
import { runAgent } from "./src/reactAgent.ts";

registerTool("roll_die", () => String(Math.floor(Math.random() * 6) + 1));

const { answer, steps } = await runAgent(
  "Roll the die once using roll_die, then FINAL ANSWER with the number."
);
```

## Project scripts

| Script | Command |
|--------|---------|
| Build | `npm run build` |
| Run example | `npm run example` |
| Dev (runs `reactAgent.ts` only; no demo) | `npm run dev` |

## Built-in tools

Defined in `src/tools.ts`: `noop`, `calculator`, `echo`.

## API

- **`runAgent(query: string, options?: RunAgentOptions): Promise<{ answer: string; steps: ReActStep[] }>`**
- **`ReActStep`**: `thought`, optional `action`, `actionInput`, `observation`

Options: `apiKey`, `baseUrl`, `model`, `maxSteps` (defaults align with env vars above; `maxSteps` default is 20).
