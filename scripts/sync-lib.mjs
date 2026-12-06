// Deciding what `npm run sync` uploads. Pure functions, tested by sync.test.mjs.
import { cleanPath } from '../lib/tree-moves.ts';

export const SUPPORTED = ['.pdf', '.docx', '.pptx', '.txt', '.md', '.csv'];
// Google's own formats are only links on disk: there is no text to upload.
export const GOOGLE_NATIVE = ['.gdoc', '.gslides', '.gsheet'];

export const endsWithAny = (name, endings) => endings.some((e) => name.toLowerCase().endsWith(e));

/** The path a file gets in the copilot: the synced folder's name, then its path inside it. */
export const documentPath = (folderName, relativePath) =>
  cleanPath(`${folderName}/${relativePath}`);

/**
 * Whether a file needs uploading. `record` is what the last sync saved for it
 * ({ hash, id }). A synced file that is unchanged and still on the site is skipped, even if
 * it was moved there. A file that was never synced is skipped when the site already has a
 * document at its path.
 */
export function needsUpload({ path, hash, record }, documents) {
  if (record) {
    return record.hash !== hash || !documents.some((doc) => doc.id === record.id);
  }
  return !documents.some((doc) => doc.filename === path);
}

/** The site address with no trailing path; only https (or this computer) gets the password. */
export function siteOrigin(address) {
  const url = new URL(address);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) throw new Error('The site address must start with https://');
  return url.origin;
}
