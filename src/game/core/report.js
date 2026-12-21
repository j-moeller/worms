/* Errors: an error in one part is thrown again on its own (so the console and the tests see it), once per
 * place and message, while the frame and the other parts go on. */

export class ErrorReporter {
  /** different errors reported per level; past that, the console has enough */
  static CAP = 200;

  constructor() {
    /** @type {Set<string>} */
    this.seen = new Set();
  }

  /** @param {unknown} e @param {string} where */
  report(e, where) {
    const key = where + ':' + (e instanceof Error ? e.message : String(e));
    if (this.seen.has(key)) return;
    const cap = ErrorReporter.CAP;
    if (this.seen.size >= cap) {
      if (this.seen.size === cap) { this.seen.add('(cap)'); console.warn(`more than ${cap} different errors: no more are reported this level`); }
      return;
    }
    this.seen.add(key);
    setTimeout(() => {
      const err = e instanceof Error ? e : new Error(String(e));
      err.message = `[${where}] ${err.message}`;
      throw err;
    });
  }

  /**
   * fn, wrapped so that an error is reported instead of thrown (it then returns undefined)
   * @template {(...args: any[]) => any} F
   * @param {string} where @param {F} fn
   * @returns {(...args: Parameters<F>) => ReturnType<F> | undefined}
   */
  guard(where, fn) {
    return (...args) => {
      try { return fn(...args); } catch (e) { this.report(e, where); return undefined; }
    };
  }

  /** a new level reports its errors afresh */
  reset() { this.seen.clear(); }
}

/** The one reporter of the page. */
export const errors = new ErrorReporter();
