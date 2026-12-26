// Web file download + pick. Native build uses fileio.ts instead.

/** Download text as a file via a temporary anchor (works in the browser and PWA). */
export async function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): Promise<void> {
  // Excel reads the BOM and shows Unicode (₹, Hindi) correctly.
  const blob = new Blob(['\ufeff' + text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Let the user pick a .csv/.xlsx file; returns its name and text (null if cancelled). */
export function pickTextFile(accept = '.csv,text/csv,text/plain'): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.setAttribute('data-testid', 'items-import-input');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    let done = false;
    const finish = (v: { name: string; text: string } | null) => { if (done) return; done = true; input.remove(); resolve(v); };
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return finish(null);
      const reader = new FileReader();
      reader.onload = () => finish({ name: file.name, text: String(reader.result ?? '') });
      reader.onerror = () => finish(null);
      reader.readAsText(file);
    };
    // If the user cancels the picker there is no reliable event; a focus check is best-effort.
    window.addEventListener('focus', () => setTimeout(() => { if (!input.files?.length) finish(null); }, 500), { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

export const canPickFile = true;
