import "dotenv/config";

const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
});

console.log("Status:", res.status);
const body = await res.json();
console.log(body.data ? body.data.map((m) => m.id) : body);