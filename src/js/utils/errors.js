export class ValidationError extends Error {
  constructor(errors, message = 'Please fix the highlighted fields.') {
    super(message);
    this.name = 'ValidationError';
    this.errors = errors; // { fieldName: 'message' }
  }
}

// Business rule bhanga holey (jemon: order thaka product delete)
export class BusinessError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BusinessError';
  }
}