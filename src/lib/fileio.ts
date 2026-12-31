// Native file download (write to cache, then open the share sheet). The web build
// uses fileio.web.ts. Importing a file on native needs a document picker we don't
// bundle yet, so pickTextFile is unavailable here and the UI points to the web app.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function downloadText(filename: string, text: string, mime = 'text/csv'): Promise<void> {
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  file.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: filename });
}

export async function pickTextFile(_accept?: string): Promise<{ name: string; text: string } | null> {
  return null;
}

export const canPickFile = false;
