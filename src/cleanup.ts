import type { Page } from "./model";

// Only match the exact bundled examples in preview caches. Never delete an
// edited document. Keep children of removed examples at the workspace root.
const examples = new Set([
  "cbf6fe01f73efaad0189dba2af083015d5e836206f3ecca321130271eab4274e",
  "92c9b29854819e7f23b6f41e38e347fd86e541b402d41d81859500e4b1d9ddcc",
  "35ba343d4ecd0a0af3ee3f77cdca448230e7ce4f3bdc0e4290c46d479a909c2b",
  "1e00db4c893e7cb6762ddcf710bdd184dd864700ae3bb29422542311d95c7592",
  "b3bddd7fe28bb154ed5369afbaa25923459316001a880bc3ac64b1f6336b9296",
  "105303a849cfcf5104166b024c19826ad0bd4e1756e536cad8ecb1538f16e104",
  "432b51d7ebf877bf1256014d1f63626d426e7621d242bb6cd246c19948bf7161",
  "7e226a2a2e3180f3597af0c7dcdfa1a4e260ec698ff9c3d2fe01954eab89e2c8",
]);
export async function removeExamples(pages: Page[]) {
  const removed = new Set<string>();
  for (const p of pages) {
    if (
      p.id.length === 36 ||
      p.db ||
      p.reminder ||
      Object.keys(p.values).length
    )
      continue;
    const bytes = new TextEncoder().encode(
      JSON.stringify([p.id, p.title, p.blocks]),
    );
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const key = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    if (examples.has(key)) removed.add(p.id);
  }
  if (!removed.size) return pages;
  return pages
    .filter((p) => !removed.has(p.id))
    .map((p) => (removed.has(p.parent) ? { ...p, parent: "" } : p));
}
