#!/usr/bin/env node
/**
 * CLI for the review packet.
 *
 *   node scripts/review-packet.ts                    every record
 *   node scripts/review-packet.ts <path-or-slug>     one record
 *   node scripts/review-packet.ts --out review.md    write to a file
 *
 * All the logic lives in src/lib/review-packet.ts, shared with the local review
 * UI in scripts/admin.ts. This file only parses arguments and writes output.
 */

import { writeFileSync } from "node:fs";
import { buildPacket, render, resolveTarget, allRecordFiles, type Packet } from "../src/lib/review-packet.ts";

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 ? args[outIndex + 1] : undefined;
// Only strip the --out pair when it is actually present: with outIndex === -1
// the naive filter also drops args[0], silently widening a one-record query to
// the whole catalog.
const positional =
  outIndex < 0 ? args : args.filter((_, index) => index !== outIndex && index !== outIndex + 1);

const files = positional.length > 0 ? positional.flatMap(resolveTarget) : allRecordFiles();
const packets = files.map(buildPacket).filter((p): p is Packet => p !== null);

if (packets.length === 0) {
  console.error("No records found under data/.");
  process.exit(2);
}

const output = render(packets);
if (outPath) {
  writeFileSync(outPath, output);
  console.log(`Wrote ${packets.length} record(s) to ${outPath}`);
} else {
  process.stdout.write(output);
}
