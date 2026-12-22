/* The memory a response's body crosses to the worker in. The page reads the body into buffers and moves each to the
 * worker; once the engine has read past a piece, the worker moves its buffer back, and the page reads the next piece
 * into it. New memory for every piece cost the page more than reading the body did, since the system clears each new
 * page of it. The page also stops reading while the worker holds enough: a body that comes faster than the engine
 * reads it otherwise piles up there whole.
 *
 * `BodyBuffers` is the page's side of a body, and `BodyPieces` the worker's. */

/** The size of a buffer the page reads into: twice the 64 kB that a read of a fast network's body often finds, so that
 * a body that has come faster than the page read it takes fewer reads. */
const bufferBytes = 131_072;

/** The most bytes of buffers a body has in the worker before the page waits: about one record batch of a wide table.
 * More kept the page reading ahead while the first rows waited to draw, and loaded no sooner. A batch that needs more
 * is let through, as {@link BodyPieces.spent} says. */
const mostHeldBytes = 32_000_000;

/** What the worker gives back of a body: the buffers the engine has read past, and the most the worker holds. */
interface Spent {
  readonly buffers: ArrayBuffer[];
  readonly most: number;
}

/** The buffers the page reads one body into, and whether the worker holds enough of them. */
class BodyBuffers {
  readonly #free: ArrayBuffer[] = [];
  #held = 0;
  #most = mostHeldBytes;
  #closed = false;
  #wake: (() => void) | null = null;

  /** Waits until the worker holds less than its most, or the body is over. */
  public async room(): Promise<void> {
    if (this.#closed || this.#held < this.#most) {
      return;
    }
    const { promise, resolve } = Promise.withResolvers<null>();
    this.#wake = (): void => {
      resolve(null);
    };
    await promise;
  }

  /** A buffer to read into: one the worker gave back, or a new one. */
  public take(): ArrayBuffer {
    return this.#free.pop() ?? new ArrayBuffer(bufferBytes);
  }

  /** The piece to send of what was read into a buffer: itself, or for one that leaves most of its buffer empty, as a
   * slow network's do, a copy of its own size, so that the worker never holds much more memory than bytes. The buffer
   * is then read into next. */
  public filled(piece: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
    if (piece.byteLength * 2 >= piece.buffer.byteLength) {
      return piece;
    }
    const copy = piece.slice();
    this.#free.push(piece.buffer);
    return copy;
  }

  /** Counts a buffer of `bytes` that moved to the worker. */
  public sent(bytes: number): void {
    this.#held += bytes;
  }

  /** Takes back what the worker has finished with; once the body is over, nothing reads into it again. */
  public returned({ buffers, most }: Spent): void {
    this.#most = most;
    for (const buffer of buffers) {
      this.#held -= buffer.byteLength;
      // A copy, or a chunk of a body that is not a byte stream, is of another size, and only counted.
      if (!this.#closed && buffer.byteLength === bufferBytes) {
        this.#free.push(buffer);
      }
    }
    this.#resume();
  }

  /** Ends the body: whoever waits for room goes on, and the buffers are let go. */
  public close(): void {
    this.#closed = true;
    this.#free.length = 0;
    this.#resume();
  }

  #resume(): void {
    if (this.#closed || this.#held < this.#most) {
      this.#wake?.();
      this.#wake = null;
    }
  }
}

/** The pieces of one body in the worker, from when they come until the engine has read past them. */
class BodyPieces {
  /** The pieces come and not yet handed to the engine. */
  #come: Uint8Array<ArrayBuffer>[] = [];
  /** The pieces the engine has, and where in the body the first starts. */
  readonly #given: Uint8Array<ArrayBuffer>[] = [];
  #givenFrom = 0;
  #held = 0;
  #most = mostHeldBytes;

  /** Whether every piece that came has been handed to the engine. */
  public get handedOver(): boolean {
    return this.#come.length === 0;
  }

  /** Keeps the next piece of the body. */
  public push(piece: Uint8Array<ArrayBuffer>): void {
    this.#come.push(piece);
    this.#held += piece.buffer.byteLength;
  }

  /** Hands the engine the pieces that have come. */
  public handOver(give: (piece: Uint8Array) => void): void {
    for (const piece of this.#come) {
      give(piece);
      this.#given.push(piece);
    }
    this.#come = [];
  }

  /**
   * What the page gets back after a step that left the engine `readBytes` into the body, or null for nothing: the
   * buffers of the pieces that end there or before, never one it is still part way through. An engine that is `waiting`
   * for the rest of a record batch while the worker holds its most would wait for ever, so the most then doubles until
   * there is room, however much one chunk of a body that is not a byte stream brought.
   */
  public spent(readBytes: number, waiting: boolean): Spent | null {
    const buffers = this.#release(readBytes);
    const short = waiting && this.#held >= this.#most;
    if (short) {
      do {
        this.#most *= 2;
      } while (this.#held >= this.#most);
    }
    return buffers.length > 0 || short ? { buffers, most: this.#most } : null;
  }

  /** Forgets the pieces that end at or before `readBytes`, and returns their buffers. */
  #release(readBytes: number): ArrayBuffer[] {
    let count = 0;
    for (const piece of this.#given) {
      const end = this.#givenFrom + piece.byteLength;
      if (end > readBytes) {
        break;
      }
      this.#givenFrom = end;
      this.#held -= piece.buffer.byteLength;
      count += 1;
    }
    return this.#given.splice(0, count).map((piece) => piece.buffer);
  }
}

export { BodyBuffers, BodyPieces, bufferBytes, mostHeldBytes };
export type { Spent };
