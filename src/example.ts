import { runAgent } from "./reactAgent.js";

const query =
  "What is (18 + 7) * 2? Use the calculator tool to compute it, then give FINAL ANSWER with only the number.";

const { answer, steps } = await runAgent(query);

console.log("Answer:\n", answer);
console.log("\nSteps:\n", JSON.stringify(steps, null, 2));
