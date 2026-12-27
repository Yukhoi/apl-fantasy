import "./setup-integration-env";

process.env.JWT_SECRET = "batch-c1-e2e-test-only-secret";
process.env.JWT_EXPIRES_IN = "1h";
