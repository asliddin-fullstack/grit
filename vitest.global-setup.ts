// Runs once in the main vitest process before any worker starts, so every worker inherits it.
// Pinned to a US zone so DST and local-vs-UTC date tests are meaningful on every machine.
export default function setup() {
  process.env.TZ = "America/New_York";
}
