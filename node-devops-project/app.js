const express = require("express");
const mongoose = require("mongoose");
const redis = require("redis");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8090;
const MONGO_URI = process.env.MONGO_URI;
const REDIS_HOST = process.env.REDIS_HOST || "redis";
const REDIS_PORT = process.env.REDIS_PORT || 6379;

let redisClient;
let mongoConnected = false;
let redisConnected = false;

async function connectMongo() {
  try {
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log("Connected to MongoDB");
  } catch (err) {
    mongoConnected = false;
    console.error("MongoDB connection failed:", err.message);
  }
}

async function connectRedis() {
  redisClient = redis.createClient({
    socket: {
      host: REDIS_HOST,
      port: Number(REDIS_PORT),
    },
  });

  redisClient.on("error", (err) => {
    redisConnected = false;
    console.error("Redis error:", err.message);
  });

  redisClient.on("ready", () => {
    redisConnected = true;
    console.log("Connected to Redis");
  });

  try {
    await redisClient.connect();
  } catch (err) {
    redisConnected = false;
    console.error("Redis connection failed:", err.message);
  }
}

app.get("/", async (req, res) => {
  let cacheHit = false;
  let cachedValue = null;

  if (redisClient && redisConnected) {
    try {
      cachedValue = await redisClient.get("welcome_message");
      if (!cachedValue) {
        await redisClient.set(
          "welcome_message",
          "Hello from Node.js DevOps Project!",
          { EX: 60 }
        );
        cachedValue = "Hello from Node.js DevOps Project!";
      } else {
        cacheHit = true;
      }
    } catch (err) {
      console.error("Redis operation failed:", err.message);
    }
  }

  res.json({
    message: cachedValue || "Hello from Node.js DevOps Project!",
    cacheHit,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

app.get("/health", async (req, res) => {
  const mongoStatus = mongoConnected && mongoose.connection.readyState === 1;
  const redisStatus = redisConnected;

  const status = mongoStatus && redisStatus ? "healthy" : "degraded";
  const httpStatus = status === "healthy" ? 200 : 503;

  res.status(httpStatus).json({
    status,
    timestamp: new Date().toISOString(),
    services: {
      mongodb: {
        status: mongoStatus ? "connected" : "disconnected",
        readyState: mongoose.connection.readyState,
      },
      redis: {
        status: redisStatus ? "connected" : "disconnected",
      },
    },
    uptime: process.uptime(),
    version: process.env.npm_package_version || "1.0.0",
  });
});

app.get("/data", async (req, res) => {
  if (!mongoConnected) {
    return res.status(503).json({ error: "MongoDB not connected" });
  }

  const cacheKey = "data_list";
  if (redisClient && redisConnected) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return res.json({ source: "cache", data: JSON.parse(cached) });
      }
    } catch (err) {
      console.error("Redis get failed:", err.message);
    }
  }

  const Item = mongoose.model(
    "Item",
    new mongoose.Schema({
      name: String,
      createdAt: { type: Date, default: Date.now },
    })
  );

  try {
    const items = await Item.find().sort({ createdAt: -1 }).limit(10);

    if (redisClient && redisConnected) {
      try {
        await redisClient.set(cacheKey, JSON.stringify(items), { EX: 30 });
      } catch (err) {
        console.error("Redis set failed:", err.message);
      }
    }

    res.json({ source: "database", data: items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function startServer() {
  await Promise.all([connectMongo(), connectRedis()]);

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`MongoDB: ${mongoConnected ? "connected" : "disconnected"}`);
    console.log(`Redis: ${redisConnected ? "connected" : "disconnected"}`);
  });
}

startServer().catch(console.error);

module.exports = app;
