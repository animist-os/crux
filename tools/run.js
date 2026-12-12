#!/usr/bin/env node
import { runCruxFile } from '../src/files.js';

try {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/run.js score.crux');
  const result = runCruxFile(process.argv[2]);
  for (const section of result.sections) console.log(String(section));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
