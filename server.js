import "dotenv/config";
import express from "express";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3001;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  message: { error: "Too many requests. Please try again later." }
});

app.use("/api/analyze", limiter);

app.get("/api/health", (req, res) => {
  res.json({ status: "Server is running" });
});

app.post("/api/analyze", async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is missing. Add it to your .env file."
      });
    }

    const { resume, role, experience } = req.body;

    if (!resume || !role) {
      return res.status(400).json({
        error: "Resume and target job role are required."
      });
    }

    const prompt = `
You are an AI Resume and Career Coach.

Analyze the following resume for the target job role.

Target Job Role: ${role}
Experience Level: ${experience || "Not specified"}

Resume:
${resume}

Important rules:
- Do not invent qualifications, skills, projects, or experience.
- Give practical suggestions suitable for students and fresh graduates.
- Resume score is an approximate AI-generated assessment, not a guarantee.
- Missing skills are suggestions for this target role, not universal requirements.
- Return only valid JSON.

Return this JSON structure:

{
  "score": 0,
  "scoreReason": "Short explanation of the score",
  "strengths": ["Strength 1", "Strength 2"],
  "weakPoints": ["Weak point 1", "Weak point 2"],
  "improvements": ["Improvement 1", "Improvement 2"],
  "improvedResume": "Improved resume text",
  "careerSuggestions": ["Career suggestion 1", "Career suggestion 2"],
  "missingSkills": ["Skill 1", "Skill 2"],
  "learningRoadmap": ["Step 1", "Step 2", "Step 3"],
  "interviewQuestions": ["Question 1", "Question 2"]
}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.4
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(response.status).json({
        error: data.error?.message || "AI service request failed."
      });
    }

    const generatedText =
      data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!generatedText) {
      return res.status(502).json({
        error: "AI did not return a valid response."
      });
    }

    const result = JSON.parse(generatedText);

    res.json({ result });

  } catch (error) {
    console.error("Server error:", error);

    res.status(500).json({
      error: "Something went wrong while analyzing the resume."
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
