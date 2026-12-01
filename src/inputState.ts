/**
 * The textarea only shows a preview of very large inputs. The authoritative full text is kept here,
 * so analysing again (button / Ctrl+Enter) never silently drops the tail of the log.
 */
export const PREVIEW_CHARS = 60000;

export interface InputState {
  /** remember `full`, return the text to show in the textarea */
  set(full: string): string;
  /** text to analyse given the textarea's current value */
  resolve(current: string): string;
  reset(): void;
}

export function createInputState(): InputState {
  let full = '';
  let preview = '';
  return {
    set(text) {
      full = text;
      preview = text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS) + '\n… (preview only: the full text is kept and analysed; edit this box to analyse your edit instead)' : text;
      return preview;
    },
    resolve(current) {
      return full && current === preview ? full : current;
    },
    reset() { full = ''; preview = ''; },
  };
}
