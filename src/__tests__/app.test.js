const request = require("supertest");
const path = require("path");

// Prevent actual server listen and DB sync locks during testing
process.env.NODE_ENV = "test";

const { app } = require("../../server");
const { sequelize } = require("../models");

describe("Express App Integration Tests", () => {
  // Close database connection after all tests complete
  afterAll(async () => {
    await sequelize.close();
  });

  describe("GET /health", () => {
    it("should return 200 OK and health message", async () => {
      const res = await request(app)
        .get("/health")
        .expect("Content-Type", /json/)
        .expect(200);

      expect(res.body).toHaveProperty("message", "Backend is good!");
    });
  });

  describe("GET /invalid-route-xyz", () => {
    it("should return 404 Not Found for unregistered routes", async () => {
      await request(app)
        .get("/invalid-route-xyz")
        .expect(404);
    });
  });
});
