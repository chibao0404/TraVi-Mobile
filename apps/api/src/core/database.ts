import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '@prisma/client'

export function openDatabase(connectionString: string) {
  // The Prisma adapter sends and reads timestamps without an offset, as UTC. On a +7 database that
  // shifts every time by 7 hours. Local days still use the +7 zone of each destination.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, options: '-c timezone=UTC' }) });
}
