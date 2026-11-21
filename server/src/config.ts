export const config = {
  // SERVER_PORT (not PORT) so tools that set PORT for Vite don't make both servers collide.
  port: Number(process.env.SERVER_PORT ?? 3001),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  isProd: process.env.NODE_ENV === 'production',
  // SQLite file, relative to the server/ folder. Use ':memory:' for a throwaway database.
  dbPath: process.env.DB_PATH ?? 'data/app.db',
};
