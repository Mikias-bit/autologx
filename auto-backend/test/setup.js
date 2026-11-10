// Deliberately override credentials so tests cannot target a configured live database.
process.env.AUTOLOGX_DATABASE_URL = 'postgresql://unused:unused@127.0.0.1:1/autologx_test';
process.env.JWT_SECRET = 'isolated-autologx-test-signing-key';
process.env.DB_ENCRYPTION_KEY = 'isolated-autologx-test-encryption-key';
process.env.NODE_ENV = 'test';
