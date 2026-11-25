/** The server could not be reached: nothing is known about what was asked. */
export class ConnectionError extends Error {
  constructor(message = 'The server could not be reached.') {
    super(message)
    this.name = 'ConnectionError'
  }
}
