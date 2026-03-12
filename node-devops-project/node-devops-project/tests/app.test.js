const request = require("supertest");

// Mock mongoose and redis before requiring app
jest.mock("mongoose", () => {
  const actualMongoose = jest.requireActual("mongoose");
  return {
    ...actualMongoose,
    connect: jest.fn().mockResolvedValue(undefined),
    connection: {
      readyState: 1,
    },
    model: jest.fn().mockReturnValue({
      find: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue([{ name: "test-item", _id: "abc123" }]),
    }),
    Schema: actualMongoose.Schema,
  };
});

const mockRedisClient = {
  connect: jest.fn().mockResolvedValue(undefined),
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue("OK"),
  on: jest.fn((event, handler) => {
    if (event === "ready") handler();
  }),
};

jest.mock("redis", () => ({
  createClient: jest.fn(() => mockRedisClient),
}));

// Set environment variables before requiring app
process.env.PORT = "8090";
process.env.MONGO_URI = "mongodb://localhost:27017/test_db";
process.env.REDIS_HOST = "localhost";
process.env.REDIS_PORT = "6379";

let app;
let server;

beforeAll(async () => {
  // Dynamically require app after mocks are set
  app = require("../app");
  // Wait briefly for async connections in app.js
  await new Promise((r) => setTimeout(r, 500));
}, 10000);

afterAll(async () => {
  if (server) server.close();
});

describe("GET /", () => {
  it("should return 200 with a welcome message", async () => {
    mockRedisClient.get.mockResolvedValueOnce("Hello from Node.js DevOps Project!");
    const res = await request(app).get("/");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("message");
    expect(res.body).toHaveProperty("timestamp");
    expect(res.body).toHaveProperty("environment");
  });

  it("should indicate cache hit when value is in Redis", async () => {
    mockRedisClient.get.mockResolvedValueOnce("Hello from Node.js DevOps Project!");
    const res = await request(app).get("/");
    expect(res.statusCode).toBe(200);
    expect(res.body.cacheHit).toBe(true);
  });

  it("should set cache when value is not in Redis", async () => {
    mockRedisClient.get.mockResolvedValueOnce(null);
    const res = await request(app).get("/");
    expect(res.statusCode).toBe(200);
    expect(res.body.cacheHit).toBe(false);
  });
});

describe("GET /health", () => {
  it("should return 200 when all services are healthy", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("status");
    expect(res.body).toHaveProperty("services");
    expect(res.body.services).toHaveProperty("mongodb");
    expect(res.body.services).toHaveProperty("redis");
    expect(res.body).toHaveProperty("uptime");
    expect(res.body).toHaveProperty("timestamp");
  });

  it("should include mongodb and redis status in health response", async () => {
    const res = await request(app).get("/health");
    expect(res.body.services.mongodb).toHaveProperty("status");
    expect(res.body.services.redis).toHaveProperty("status");
  });
});

describe("GET /data", () => {
  it("should return data from database when cache misses", async () => {
    mockRedisClient.get.mockResolvedValueOnce(null);
    const res = await request(app).get("/data");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("source");
    expect(res.body).toHaveProperty("data");
  });

  it("should return data from cache when available", async () => {
    mockRedisClient.get.mockResolvedValueOnce(
      JSON.stringify([{ name: "cached-item" }])
    );
    const res = await request(app).get("/data");
    expect(res.statusCode).toBe(200);
    expect(res.body.source).toBe("cache");
  });
});
