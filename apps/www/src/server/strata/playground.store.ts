import { PLAYGROUND_MAX_NOTES } from "../../shared/playground.models";
import type { PlaygroundNote, PlaygroundStage } from "../../shared/playground.models";

/**
 * The playground's only state: a few synthetic notes per sandbox, in this server instance's
 * memory. A sandbox is a random identifier the browser generates; it is not an account and gives
 * access to nothing else. Everything is bounded, nothing is persisted, and an instance restart or
 * another Worker isolate starts empty.
 */
export interface Sandbox {
  readonly notes: PlaygroundNote[];
  nextId: number;
  previous: { route: string; stages: PlaygroundStage[] } | null;
}

const MAX_SANDBOXES = 200;

export class PlaygroundStore {
  readonly #sandboxes = new Map<string, Sandbox>();

  /** The sandbox for `id`, created empty. The least recently used one is dropped at the limit. */
  open(id: string): Sandbox {
    let sandbox = this.#sandboxes.get(id);

    if (sandbox) {
      this.#sandboxes.delete(id);
    } else {
      sandbox = { notes: [], nextId: 1, previous: null };
      if (this.#sandboxes.size >= MAX_SANDBOXES) {
        const oldest = this.#sandboxes.keys().next().value;

        if (oldest !== undefined) this.#sandboxes.delete(oldest);
      }
    }
    this.#sandboxes.set(id, sandbox);

    return sandbox;
  }

  get size(): number {
    return this.#sandboxes.size;
  }
}

export const isFull = (sandbox: Sandbox): boolean => sandbox.notes.length >= PLAYGROUND_MAX_NOTES;

export const playgroundStore = new PlaygroundStore();
