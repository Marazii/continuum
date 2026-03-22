import { PrismaClient } from '@prisma/client'

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined
}

/**
 * Prisma client singleton with connection management.
 *
 * In development, we attach the client to the global object to prevent
 * exhausting the database connection pool due to hot module reloading.
 * In production, a single module-level instance is used.
 */
function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['warn', 'error'],
    errorFormat: process.env.NODE_ENV === 'development' ? 'pretty' : 'minimal',
  })

  return client
}

const prisma: PrismaClient =
  process.env.NODE_ENV === 'production'
    ? createPrismaClient()
    : (global.__prisma ?? (global.__prisma = createPrismaClient()))

/**
 * Gracefully disconnect from the database on process termination.
 * This is important for long-running processes to avoid connection leaks.
 */
async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect()
}

process.on('beforeExit', async () => {
  await disconnectPrisma()
})

process.on('SIGINT', async () => {
  await disconnectPrisma()
  process.exit(0)
})

process.on('SIGTERM', async () => {
  await disconnectPrisma()
  process.exit(0)
})

export { prisma, disconnectPrisma }
export default prisma