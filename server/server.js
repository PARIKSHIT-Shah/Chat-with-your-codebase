require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));

// Cache the MongoDB connection across serverless invocations
let isConnected = false;
async function connectDB() {
  if (isConnected) return;
  try {
    await mongoose.connect(process.env.MONGO_URI);
    isConnected = true;
    console.log("MongoDB connected");
  } catch (err) {
    console.error("MongoDB connection error:", err.message);
  }
}
connectDB();

app.get("/", (req, res) => res.json({ status: "ok", message: "API root" }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", require("./routes/ingest"));
app.use("/api", require("./routes/ask"));

const PORT = process.env.PORT || 5000;

// Only run app.listen() locally — Vercel imports the app directly
if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

module.exports = app;
