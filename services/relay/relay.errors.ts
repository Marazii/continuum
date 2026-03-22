export class RelayValidationError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'RelayValidationError';
  }
}

export class RelayUnsupportedModelError extends Error {
  constructor(model: string) {
    super(`Unsupported model: ${model}`);
    this.name = 'RelayUnsupportedModelError';
  }
}

export class RelayTimeoutError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'RelayTimeoutError';
  }
}

export class RelayNotFoundError extends Error {
  constructor(id: string) {
    super(`Relay session not found: ${id}`);
    this.name = 'RelayNotFoundError';
  }
}