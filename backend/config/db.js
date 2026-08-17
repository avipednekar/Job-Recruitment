import dns from "node:dns";
import mongoose from "mongoose";

// Fix for Node.js `querySrv ECONNREFUSED` on Windows/ISPs that fail to resolve SRV records
try {
  dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
  if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder("ipv4first");
  }
} catch (dnsErr) {
  console.warn("[DNS] Unable to override DNS servers:", dnsErr.message);
}

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      throw new Error("MONGO_URI environment variable is not defined in .env");
    }

    const conn = await mongoose.connect(uri, {
      dbName: process.env.MONGO_DB_NAME || "ai_recruitment",
      serverSelectionTimeoutMS: 10000,
    });
    console.log(` MongoDB Connected (Mongoose): ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message || error}`);
    console.error(`Tip: If you see querySrv ECONNREFUSED, make sure:`);
    console.error(`   1. Your current IP is whitelisted in MongoDB Atlas (Network Access -> Add IP Address -> 0.0.0.0/0).`);
    console.error(`   2. Your WiFi / ISP is not blocking DNS port 53 or MongoDB port 27017.`);
    process.exit(1);
  }
};

export default connectDB;
