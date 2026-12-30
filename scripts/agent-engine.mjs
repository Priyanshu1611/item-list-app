// Builds /udhaar-call-demo/agent.js from the app's own calling rules (intent.ts),
// so the browser "Test call" classifies replies exactly like the unit-tested
// module. intent.ts imports nothing, so this is a straight transpile into an
// IIFE that exposes window.MDBAgent.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import ts from 'typescript';

const FILES = ['src/modules/calling/intent.ts'];
const EXPOSE = ['classifyReply', 'extractDate'];

export function buildAgentEngine(out) {
  const parts = FILES.map((f) => {
    let js = ts.transpileModule(readFileSync(f, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
    js = js.replace(/^export\s*\{[^}]*\};?\s*$/gm, '').replace(/^export\s+(?=(const|function|let|class|async|interface|type)\b)/gm, '');
    if (/^\s*(import|export)\b/m.test(js)) throw new Error(`${f}: an import or export was left in the agent engine`);
    return `// ${f}\n${js}`;
  });
  const body = `(function () {\n'use strict';\n${parts.join('\n')}\nwindow.MDBAgent = { ${EXPOSE.join(', ')} };\n})();\n`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, body);
}

if (process.argv[1] && process.argv[1].endsWith('agent-engine.mjs')) buildAgentEngine(process.argv[2] ?? '/tmp/agent.js');
