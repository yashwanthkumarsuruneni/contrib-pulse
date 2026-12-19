/** An error that becomes an SVG error card with the given HTTP status. */
export class CardError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
