import { z } from 'zod';

/**
 * A Zod schema for a file input value.
 *
 * `z.instanceof(FileList)` cannot be used directly in a schema: Zod evaluates
 * the `instanceof` check as soon as the schema is *defined*, and these schemas
 * live at module scope. On the server `FileList` does not exist, so the module
 * throws `ReferenceError: FileList is not defined` while loading — which crashes
 * the whole server process, not just the page that imports it.
 *
 * This validator defers the check to parse time, which only ever happens in the
 * browser, and accepts a plain string too so an already-uploaded URL passes.
 */
export const fileListOrString = z.custom<FileList | string>(
  (value) =>
    typeof value === 'string' ||
    (typeof FileList !== 'undefined' && value instanceof FileList),
  { message: 'Expected a file or a URL string' }
);

/** Optional variant of {@link fileListOrString}. */
export const optionalFileListOrString = fileListOrString.optional();
