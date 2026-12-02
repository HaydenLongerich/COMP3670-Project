export const config = {
  // SERVER_PORT (not PORT) so tools that set PORT for Vite don't make both servers collide.
  port: Number(process.env.SERVER_PORT ?? 3001),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  isProd: process.env.NODE_ENV === 'production',
  // SQLite file, relative to the server/ folder. Use ':memory:' for a throwaway database.
  dbPath: process.env.DB_PATH ?? 'data/app.db',
  // Address to listen on. Unset = every interface (dev, LAN, Delta). On the VM it's
  // 127.0.0.1, so only Nginx on the same machine can reach the app.
  host: process.env.HOST || undefined,
  // Behind a reverse proxy (Nginx on the VM) set TRUST_PROXY=1: Express then believes the
  // proxy's X-Forwarded-Proto header, so req.secure is true for HTTPS visitors and login
  // cookies get the Secure flag. Only the local proxy is trusted ('loopback').
  trustProxy: process.env.TRUST_PROXY === '1',
};
