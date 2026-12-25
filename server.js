const express = require("express");
const { Pool } = require("pg");
const path = require("path");
const crypto = require("crypto");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL environment variable.");
  process.exit(1);
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false
});

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT DEFAULT '',
      questions JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      student_name TEXT NOT NULL,
      answers JSONB NOT NULL,
      score NUMERIC NOT NULL,
      total NUMERIC NOT NULL,
      submitted_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}
const adminOnly = (req, res, next) => {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return res.status(503).json({ error: "Chưa cấu hình mật khẩu quản trị." });
  const supplied = req.headers["x-admin-password"] || "";
  const a = Buffer.from(String(supplied));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Mật khẩu quản trị không đúng." });
  }
  next();
};
const clean = (v, max=160) => String(v ?? "").trim().slice(0, max);
function validateQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 200) return "Đề cần có từ 1 đến 200 câu hỏi.";
  for (const [i,q] of questions.entries()) {
    if (!["mcq","tf","short"].includes(q.type) || !clean(q.text,2000)) return `Câu ${i+1} chưa hợp lệ.`;
    if (q.type === "mcq" && (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some(x=>!clean(x,500)) || !["0","1","2","3"].includes(String(q.answer)))) return `Câu trắc nghiệm ${i+1} cần đủ 4 lựa chọn và đáp án.`;
    if (q.type === "tf" && !["true","false"].includes(String(q.answer))) return `Câu đúng/sai ${i+1} cần chọn đáp án.`;
    if (q.type === "short" && !clean(q.answer,500)) return `Câu trả lời ngắn ${i+1} cần có đáp án.`;
  }
  return null;
}
function norm(v) { return String(v ?? "").trim().toLocaleLowerCase("vi").replace(/\s+/g," "); }

app.get("/api/health", (_req,res)=>res.json({ok:true}));
app.post("/api/admin/verify", adminOnly, (_req,res)=>res.json({ok:true}));

app.get("/api/exams", async (_req,res) => {
  const r = await pool.query("SELECT id,title,subject,description,created_at,jsonb_array_length(questions) AS question_count FROM exams ORDER BY created_at DESC");
  res.json(r.rows);
});
app.get("/api/exams/:id", async (req,res) => {
  const r = await pool.query("SELECT id,title,subject,description,questions FROM exams WHERE id=$1",[req.params.id]);
  if (!r.rowCount) return res.status(404).json({error:"Không tìm thấy đề thi."});
  res.json(r.rows[0]);
});
app.post("/api/exams", adminOnly, async (req,res) => {
  const title=clean(req.body.title,160), subject=clean(req.body.subject,80), description=clean(req.body.description,1000), questions=req.body.questions;
  if (!title || !subject) return res.status(400).json({error:"Vui lòng nhập tên đề và môn học."});
  const problem=validateQuestions(questions); if(problem) return res.status(400).json({error:problem});
  const id=crypto.randomUUID();
  await pool.query("INSERT INTO exams(id,title,subject,description,questions) VALUES($1,$2,$3,$4,$5)",[id,title,subject,description,JSON.stringify(questions)]);
  res.status(201).json({id});
});
app.put("/api/exams/:id", adminOnly, async (req,res) => {
  const title=clean(req.body.title,160), subject=clean(req.body.subject,80), description=clean(req.body.description,1000), questions=req.body.questions;
  if (!title || !subject) return res.status(400).json({error:"Vui lòng nhập tên đề và môn học."});
  const problem=validateQuestions(questions); if(problem) return res.status(400).json({error:problem});
  const r=await pool.query("UPDATE exams SET title=$1,subject=$2,description=$3,questions=$4 WHERE id=$5",[title,subject,description,JSON.stringify(questions),req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:"Không tìm thấy đề thi."});
  res.json({ok:true});
});
app.delete("/api/exams/:id", adminOnly, async (req,res) => {
  const r=await pool.query("DELETE FROM exams WHERE id=$1",[req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:"Không tìm thấy đề thi."});
  res.json({ok:true});
});
app.post("/api/exams/:id/submit", async (req,res) => {
  const student=clean(req.body.student,100), answers=req.body.answers;
  if(!student) return res.status(400).json({error:"Vui lòng nhập họ tên."});
  if(!answers || typeof answers!=="object") return res.status(400).json({error:"Bài làm không hợp lệ."});
  const r=await pool.query("SELECT questions FROM exams WHERE id=$1",[req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:"Không tìm thấy đề thi."});
  const qs=r.rows[0].questions;
  let score=0;
  qs.forEach((q,i)=>{ if(norm(answers[i])===norm(q.answer)) score++; });
  const total=qs.length, id=crypto.randomUUID();
  await pool.query("INSERT INTO attempts(id,exam_id,student_name,answers,score,total) VALUES($1,$2,$3,$4,$5,$6)",[id,req.params.id,student,JSON.stringify(answers),score,total]);
  res.json({id,score,total,percent:Math.round(score/total*100)});
});
app.get("/api/exams/:id/results", adminOnly, async (req,res) => {
  const r=await pool.query("SELECT id,student_name,score,total,submitted_at FROM attempts WHERE exam_id=$1 ORDER BY submitted_at DESC",[req.params.id]);
  res.json(r.rows);
});
app.get("/admin", (_req,res)=>res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("/exam/:id", (_req,res)=>res.sendFile(path.join(__dirname,"public","exam.html")));
app.get("*", (_req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));

const port=process.env.PORT||3000;
init().then(()=>app.listen(port,()=>console.log(`KHANH EXAM running on ${port}`))).catch(e=>{console.error(e);process.exit(1);});
