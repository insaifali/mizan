export class RuleNeedsVerification extends Error {
  constructor(readonly provision: string) {
    super(`Rule needs verification: ${provision}`);
    this.name = "RuleNeedsVerification";
  }
}
