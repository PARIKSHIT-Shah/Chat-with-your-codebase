const mongoose = require("mongoose");

const codeChunkSchema = new mongoose.Schema(
  {
    repo: { type: String, index: true },
    file: { type: String, required: true },
    content: { type: String, required: true },
    startLine: { type: Number, default: 0 },
    endLine: { type: Number, default: 0 },
    embedding: { type: [Number], required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("CodeChunk", codeChunkSchema);
