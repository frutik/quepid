/**
 * Comparison selection state.
 *
 * Snapshot fetching and diff scoring use the live-query runtime, but the
 * selected snapshot ids no longer need to live in a service object.
 */
export class DiffStateStore extends EventTarget {
  constructor() {
    super()
    this.reset()
  }

  reset() {
    this._selections = []
    this._includeNow = true
    this._disabled = false
    this.dispatchEvent(new CustomEvent("change", { detail: this.snapshot() }))
  }

  // `includeNow: false` compares the snapshots with each other, leaving the current search out.
  enable(selections = [], { includeNow = true } = {}) {
    this._selections = selections.map(String)
    this._includeNow = includeNow
    this._disabled = false
    this.dispatchEvent(new CustomEvent("change", { detail: this.snapshot() }))
  }

  disable() {
    this._selections = []
    this._includeNow = true
    this._disabled = true
    this.dispatchEvent(new CustomEvent("change", { detail: this.snapshot() }))
  }

  selections() {
    return this._disabled ? [] : [...this._selections]
  }

  includeNow() {
    return this._disabled || this._includeNow
  }

  snapshot() {
    return {
      selections: this.selections(),
      includeNow: this.includeNow(),
      disabled: this._disabled
    }
  }
}

export const diffStateStore = new DiffStateStore()
