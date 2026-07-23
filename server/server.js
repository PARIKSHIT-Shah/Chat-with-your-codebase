require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err.message));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", require("./routes/ingest"));
app.use("/api", require("./routes/ask"));

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
