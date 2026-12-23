export class TransferDeadlinePassedError extends Error {
  constructor(
    public readonly acceptedAt?: Date,
    public readonly deadlineAt?: Date,
  ) {
    super("Transfer deadline has passed for this gameweek");
    this.name = "TransferDeadlinePassedError";
  }
}
