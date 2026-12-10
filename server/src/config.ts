export const config = {
  port: Number(process.env.SERVER_PORT ?? 3001),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  isProd: process.env.NODE_ENV === 'production',
  dbPath: process.env.DB_PATH ?? 'data/app.db',
  host: process.env.HOST || undefined,
  trustProxy: process.env.TRUST_PROXY === '1',
};
