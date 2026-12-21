/* Fetches a grid starts for a choice of rows, which a later choice, or the view they fetch from closing, outdates:
 * what an outdated one fetched is dropped, and its failure, as a closed view's, is nobody's to hear. */

/** Waits for `running`, reporting its failure only while it is `current`. */
async function heard(running: Promise<void>, current: () => boolean): Promise<void> {
  try {
    await running;
  } catch (error: unknown) {
    if (current()) {
      throw error;
    }
  }
}

/** Runs fetches, each outdating those before it. */
class Outdating {
  #generation = 0;

  /** Outdates every run so far. */
  public cancel(): void {
    this.#generation += 1;
  }

  /** Runs `work` after outdating every run before it. Its `current` says whether it still stands: no later run or
   * cancel came, and `alive` still holds. A failure once it no longer stands is dropped. */
  public run(work: (current: () => boolean) => Promise<void>, alive: () => boolean): void {
    this.cancel();
    const generation = this.#generation;
    const current = (): boolean => generation === this.#generation && alive();
    heard(work(current), current).catch(reportError);
  }
}

export { Outdating };
