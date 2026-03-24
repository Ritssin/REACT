export type ToolHandler = (input: string) => Promise<string> | string;

const tools = new Map<string, ToolHandler>();

export function registerTool(name: string, handler: ToolHandler): void {
  tools.set(name, handler);
}

export function getTool(name: string): ToolHandler | undefined {
  return tools.get(name);
}

export function listToolNames(): string[] {
  return [...tools.keys()];
}

registerTool("noop", () => "No operation performed.");

registerTool("calculator", (input) => {
  const expr = input.trim().replace(/\s+/g, "");
  if (!/^[\d+\-*/().]+$/.test(expr)) {
    return "Error: only digits and + - * / ( ) allowed.";
  }
  try {
    const result = Function(`"use strict"; return (${expr})`)() as number;
    if (typeof result !== "number" || !Number.isFinite(result)) {
      return "Error: expression did not evaluate to a finite number.";
    }
    return String(result);
  } catch {
    return "Error: invalid expression.";
  }
});

registerTool("echo", (input) => input);
