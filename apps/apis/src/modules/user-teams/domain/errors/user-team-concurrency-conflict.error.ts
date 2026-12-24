export class UserTeamConcurrencyConflictError extends Error {
  constructor() {
    super("User team state has changed concurrently");
    this.name = "UserTeamConcurrencyConflictError";
  }
}
