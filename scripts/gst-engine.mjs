// Builds /gst-bill-maker/engine.js from the app's own bill code (gst.ts, invoiceHtml.ts and the
// helpers they use), so the free bill maker rounds, prints and words amounts exactly like the app.
// Each file is turned into plain JS with TypeScript and joined into one script; imports become
// plain names, since the files share one scope. qrcode-generator comes from /pay/qrcode.js.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import ts from 'typescript';

const FILES = ['src/lib/gstin.ts', 'src/lib/states.ts', 'src/lib/format.ts', 'src/lib/upi.ts', 'src/lib/madeWith.ts',
  'src/modules/billing/amountInWords.ts', 'src/modules/billing/gst.ts', 'src/modules/billing/invoiceHtml.ts'];
const EXPOSE = ['computeBill', 'isInterState', 'financialYear', 'invoiceHtml', 'invoiceText', 'isValidGstin', 'GST_STATES', 'GST_RATES', 'stateName', 'amountInWords', 'rupees'];

export function buildEngine(out) {
  const parts = FILES.map((f) => {
    let js = ts.transpileModule(readFileSync(f, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
    const aliases = [];
    js = js.replace(/^import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"][^'"]+['"];?\s*$/gm, (_, what) => {
      const m = what.match(/\{([^}]*)\}/);
      if (m) m[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => { const [a, b] = s.split(/\s+as\s+/); if (b) aliases.push(`const ${b} = ${a};`); });
      return '';
    });
    js = js.replace(/^export\s*\{[^}]*\};?\s*$/gm, '').replace(/^export\s+(?=(const|function|let|class|async)\b)/gm, '');
    if (/^\s*(import|export)\b/m.test(js)) throw new Error(`${f}: an import or export was left in the bill maker engine`);
    return `// ${f}\n${js}\n${aliases.join('\n')}`;
  });
  const body = `(function () {\n'use strict';\n${parts.join('\n')}\nwindow.MDB = { ${EXPOSE.join(', ')} };\n})();\n`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, body);
}

if (process.argv[1] && process.argv[1].endsWith('gst-engine.mjs')) buildEngine(process.argv[2] ?? '/tmp/engine.js');
