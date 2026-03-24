import "dotenv/config";
import { getTool, listToolNames } from "./tools.js";

export interface ReActStep {
  thought: string;
  action?: string;
  actionInput?: string;
  observation?: string;
}

export interface RunAgentResult {
  answer: string;
  steps: ReActStep[];
}

function buildSystemPrompt(): string {
  return `You are a reasoning agent. At each step, output:
Thought: [your reasoning]
Action: [tool_name]
Action Input: [input for the tool]
When you have enough info, output:
FINAL ANSWER: [your answer]

Available tools: ${listToolNames().join(", ")}.
Use exactly one tool per step until you can give the final answer.`;
}

/** Split assistant text into labeled sections (handles multiline bodies). */
function parseLabeledSections(text: string): Map<string, string> {
  const re = /\b(Thought|Action|Action Input|FINAL\s+ANSWER)\s*:/gi;
  const markers: { label: string; contentStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    markers.push({
      label: m[1].replace(/\s+/g, " ").trim(),
      contentStart: m.index + m[0].length,
    });
  }
  const map = new Map<string, string>();
  for (let i = 0; i < markers.length; i++) {
    const end = markers[i + 1]?.contentStart ?? text.length;
    const body = text.slice(markers[i].contentStart, end).trim();
    const key = markers[i].label.toLowerCase();
    const normalized =
      key === "final answer" ? "FINAL ANSWER" : markers[i].label;
    map.set(normalized, body);
  }
  return map;
}

function parseModelOutput(text: string): {
  thought: string;
  action?: string;
  actionInput?: string;
  finalAnswer?: string;
} {
  const sections = parseLabeledSections(text);
  const finalRaw = sections.get("FINAL ANSWER");
  if (finalRaw !== undefined) {
    const thought =
      sections.get("Thought")?.trim() ||
      "(no explicit thought before final answer)";
    return {
      thought,
      finalAnswer: finalRaw.trim(),
    };
  }

  return {
    thought: sections.get("Thought")?.trim() ?? "",
    action: sections.get("Action")?.trim(),
    actionInput: sections.get("Action Input")?.trim(),
  };
}

async function chatComplete(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options: { apiKey: string; baseUrl: string; model: string }
): Promise<string> {
  const url = `${options.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages,
      temperature: 0.2,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM request failed ${res.status}: ${errText}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (content == null || content === "") {
    throw new Error("Empty model response");
  }
  return content;
}

export interface RunAgentOptions {
  /** OpenAI-compatible API key */
  apiKey?: string;
  /** Base URL without trailing path, e.g. https://api.openai.com/v1 */
  baseUrl?: string;
  model?: string;
  maxSteps?: number;
}

/**
 * Runs a ReAct loop (reason → act → observe) until the model emits
 * `FINAL ANSWER: ...` or maxSteps is reached.
 */
export async function runAgent(
  query: string,
  options: RunAgentOptions = {}
): Promise<RunAgentResult> {
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Missing API key: set OPENAI_API_KEY or pass options.apiKey"
    );
  }
  const baseUrl =
    options.baseUrl ??
    process.env.OPENAI_BASE_URL ??
    "https://api.openai.com/v1";
  const model = options.model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const maxSteps = options.maxSteps ?? 20;

  const steps: ReActStep[] = [];
  const messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }> = [
    { role: "system", content: buildSystemPrompt() },
    { role: "user", content: query },
  ];

  for (let i = 0; i < maxSteps; i++) {
    const raw = await chatComplete(messages, { apiKey, baseUrl, model });
    messages.push({ role: "assistant", content: raw });

    const parsed = parseModelOutput(raw);

    if (parsed.finalAnswer !== undefined) {
      steps.push({
        thought: parsed.thought,
        observation: undefined,
      });
      return { answer: parsed.finalAnswer, steps };
    }

    const { thought, action, actionInput } = parsed;
    if (!action || actionInput === undefined || actionInput === "") {
      steps.push({
        thought,
        observation:
          "Parse error: expected Action and Action Input, or FINAL ANSWER.",
      });
      const fixMsg = `Your last reply was missing a valid Action + Action Input, or a FINAL ANSWER. Raw reply:\n${raw}\n\nPlease follow the required format.`;
      messages.push({ role: "user", content: fixMsg });
      continue;
    }

    const handler = getTool(action);
    let observation: string;
    if (!handler) {
      observation = `Unknown tool "${action}". Available: ${listToolNames().join(", ")}.`;
    } else {
      try {
        observation = await Promise.resolve(handler(actionInput));
      } catch (e) {
        observation =
          e instanceof Error ? e.message : String(e);
      }
    }

    steps.push({
      thought,
      action,
      actionInput,
      observation,
    });

    messages.push({
      role: "user",
      content: `Observation: ${observation}`,
    });
  }

  return {
    answer:
      "Agent stopped: max steps reached without FINAL ANSWER. See steps for trace.",
    steps,
  };
}
