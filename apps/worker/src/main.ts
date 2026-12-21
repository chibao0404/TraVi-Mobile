import { PgBoss } from "pg-boss";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const target = new URL(connectionString);
if (process.argv[2] !== "--check" || target.hostname !== "127.0.0.1" || !/^\/ie307_sl00_[a-z0-9_]+$/.test(target.pathname)) {
  throw new Error("SL00 worker requires --check and an isolated loopback database");
}

const queue = new PgBoss({ connectionString });
queue.on("error", error => console.error(error.message));
await queue.start();
try {
  console.log("pg-boss worker connection ready");
} finally {
  await queue.stop();
}
