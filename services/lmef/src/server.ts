import app from './app';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3002;

const server = app.listen(PORT, () => {
  console.log(`[lmef] HTTP server listening on port ${PORT}`);
});

process.on('SIGTERM', () => {
  console.log('[lmef] SIGTERM received – shutting down gracefully');
  server.close(() => {
    console.log('[lmef] HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('[lmef] SIGINT received – shutting down gracefully');
  server.close(() => {
    console.log('[lmef] HTTP server closed');
    process.exit(0);
  });
});

export default server;