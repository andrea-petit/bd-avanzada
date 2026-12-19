process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-para-pruebas-1234567890';
process.env.JWT_EXPIRES_IN = '8h';
process.env.DATABASE_URL = 'postgres://test:test@localhost:5432/test';
process.env.CORS_ORIGIN = 'http://localhost:5173';
