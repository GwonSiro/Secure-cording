// <R14-3> 서버에서 고유한 파일명 생성
import { randomUUID } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { pool } from "../db/pool.js";

export const fileRouter = Router();

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, {recursive:true});

// <R14-1> 최대 파일 업로드 크기를 5MB로 제한
const MAX_SIZE = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(uploadDir, {recursive:true});
      cb(null, uploadDir);
    },
        filename: (_req, file, cb) => {
      // 브라우저가 보낸 한글 파일명이 깨지지 않도록 UTF-8로 다시 읽음
      file.originalname = Buffer.from(file.originalname, "latin1").toString("utf8");

      // <R14-3> 사용자 파일명 대신 UUID로 저장 파일명 생성
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${randomUUID()}${ext}`);
    }
  }),
    // <R14-1> 정확히 5MB까지 허용
  limits: { fileSize: MAX_SIZE + 1 },

  // <R14-2> 허용된 파일 확장자만 업로드 가능
  fileFilter: (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".pdf", ".txt"];
    const ext = path.extname(file.originalname).toLowerCase();

    if (!allowed.includes(ext)) {
      return cb(new Error("INVALID_EXTENSION"));
    }

    cb(null, true);
  }
});

fileRouter.post(
  "/upload",

  // [R11-5] 비로그인 사용자의 파일 업로드 차단
  // multer가 파일을 저장하기 전에 로그인 여부를 먼저 확인한다.
  (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({message: "not logged in"});
    }
    next();
  },

    // <R14-1> 5MB 초과 시 HTTP 413 반환
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err instanceof multer.MulterError &&
          err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          message: "파일 크기는 5MB를 초과할 수 없습니다."
        });
      }

            // <R14-2> 허용되지 않은 확장자는 HTTP 400 반환
      if (err?.message === "INVALID_EXTENSION") {
        return res.status(400).json({
          message: "허용되지 않은 파일 확장자입니다."
        });
      }

      if (err) return next(err);
      next();
    });
  },

    async (req, res) => {
    const user = req.session.user as any;
    const file = req.file;
    if (!file) return res.status(400).json({message: "no file"});

    // <R14-1> 실제 파일 크기를 다시 검사
    // 5MB 초과 파일 삭제 및 DB 등록 차단
    if (file.size > MAX_SIZE) {
      fs.unlinkSync(file.path);
      return res.status(413).json({
        message: "파일 크기는 5MB를 초과할 수 없습니다."
      });
    }

        // <R14-8> 기존 R10 SQL Injection 방어 적용
    // 사용자 입력값을 SQL문과 분리하여 바인딩 처리
    await pool.execute(
      `INSERT INTO attachments(post_id, user_id, original_name, stored_name, mime_type, size)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.body.postId,
        user.id,
        file.originalname,
        file.filename,
        file.mimetype,
        file.size
      ]
    );
        // <R14-4> 서버 내부 저장 경로 노출 방지
    res.json({
      message: "uploaded",
      file: {
        originalname: file.originalname,
        filename: file.filename,
        mimetype: file.mimetype,
        size: file.size
      }
    });
  }
);

fileRouter.get("/download", async (req, res) => {
  // <R14-6> 비로그인 사용자의 파일 다운로드 차단
  if (!req.session.user) {
    return res.status(401).json({message: "not logged in"});
  }

  const name = String(req.query.name ?? "");

  // <R14-5> 파일명에 경로 조작 문자가 포함된 경우 차단
  if (!name || name.includes("..") ||
      name.includes("/") || name.includes("\\")) {
    return res.status(400).json({message: "invalid file name"});
  }

  // <R14-5> DB에 등록된 첨부파일인지 확인
    // <R14-6> 열람 가능한 게시글에 속한 첨부파일인지 확인
  const [rows] = await pool.execute<any[]>(
    `SELECT a.stored_name
     FROM attachments a
     INNER JOIN posts p ON a.post_id = p.id
     WHERE a.stored_name = ?`,
    [name]
  );

  if (rows.length === 0) {
    return res.status(404).json({message: "file not found"});
  }

  // <R14-5> uploads 폴더 외부 접근 차단
  const root = path.resolve(uploadDir);
  const target = path.resolve(root, rows[0].stored_name);

  if (!target.startsWith(root + path.sep)) {
    return res.status(403).json({message: "access denied"});
  }

    // <R14-7> 브라우저에서 직접 실행하지 않고 첨부파일로 다운로드
  res.download(target);
});
