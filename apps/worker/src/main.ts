import { PgBoss } from "pg-boss";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const target = new URL(connectionString);
if (!["--check","--bookings"].includes(process.argv[2]) || target.hostname !== "127.0.0.1" || !/^\/ie307_sl00_[a-z0-9_]+$/.test(target.pathname)) {
  throw new Error("Worker requires --check or --bookings and an isolated loopback database");
}

const queue = new PgBoss({ connectionString });
queue.on("error", error => console.error(error.message));
await queue.start();
try {
  if(process.argv[2]==='--bookings'){
    // API builds first. Use its existing Prisma adapter and shared transition boundary.
    const runtime=new URL('../../api/dist/',import.meta.url)
    const {openDatabase}=await import(new URL('core/database.js',runtime).href)
    const {startJobs,scenario}=await import(new URL('modules/bookings/booking-jobs.js',runtime).href)
    const {startNoticeJobs}=await import(new URL('modules/notices/weather-notices.js',runtime).href)
    const {startPriceJobs}=await import(new URL('modules/price-watch/price-check.js',runtime).href)
    const db=openDatabase(connectionString)
    try{
      const stop=await startJobs(db,queue)
      await startNoticeJobs(db,queue)
      await startPriceJobs(db,queue)
      console.log('SL04 worker ready',scenario()??'booking mode of each hotel')
      await new Promise<void>(done=>{
        process.once('SIGINT',done)
        process.once('SIGTERM',done)
        const parent=process.ppid
        const watch=setInterval(()=>{try{process.kill(parent,0)}catch{clearInterval(watch);done()}},3000)
        watch.unref()
      })
      stop()
    }finally{await db.$disconnect()}
  }else console.log("pg-boss worker connection ready");
} finally {
  await queue.stop();
}
