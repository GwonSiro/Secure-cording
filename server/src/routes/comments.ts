
import { Router } from "express";
import { pool } from "../db/pool.js";

export const commentRouter = Router({mergeParams: true});

commentRouter.get("/", async (req, res) => {
  const {postId} = req.params as Record<string, string>;

  // [R10-2] 게시글 ID는 양의 정수만 허용한다.
  const id = Number(postId);

  if (!/^[1-9]\d*$/.test(postId) || !Number.isSafeInteger(id)) {
    return res.status(400).json({ message: "Invalid post id" });
  }

  // [R14-8] 기존 SQL Injection 방어 보완
  // 게시글 ID를 SQL문에 직접 삽입하지 않고 바인딩 처리한다.
  const [rows] = await pool.execute(
    `SELECT c.id, c.user_id, c.content, c.created_at, u.name AS authorName
     FROM comments c JOIN users u ON c.user_id=u.id
     WHERE c.post_id=?
     ORDER BY c.id`,
    [id]
  );

  res.json(rows);
});

commentRouter.post("/", async (req, res) => {
  // [R11-5] 비로그인 사용자의 댓글 작성 차단
  // 로그인 세션이 없으면 401 오류를 반환한다.
  if (!req.session.user) {
    return res.status(401).json({ message: "not logged in" });
  }

  const {postId} = req.params as Record<string, string>;
  const user = req.session.user;
  const {content} = req.body;

  // [R10-2] 게시글 ID는 양의 정수만 허용한다.
  const id = Number(postId);

  if (!/^[1-9]\d*$/.test(postId) || !Number.isSafeInteger(id)) {
    return res.status(400).json({ message: "Invalid post id" });
  }

  // [R14-8] 댓글 내용의 자료형 및 빈 문자열 검증
  if (typeof content !== "string" || content.trim().length === 0) {
    return res.status(400).json({ message: "Invalid content" });
  }

  // [R14-8] 기존 SQL Injection 방어 보완
  // 사용자 입력값을 SQL문과 분리하여 바인딩 처리한다.
  await pool.execute(
    `INSERT INTO comments(post_id, user_id, content)
     VALUES (?, ?, ?)`,
    [id, user.id, content]
  );

  res.json({message: "created"});
});

commentRouter.delete("/:commentId", async (req, res) => {
  // [R11-5] 비로그인 사용자의 댓글 삭제 차단
  // 로그인 세션이 없으면 401 오류를 반환한다.
  if (!req.session.user) {
    return res.status(401).json({ message: "not logged in" });
  }

  // <R12-1> 세션 사용자 및 요청 ID 확인
  const actor = req.session.user;
  const params = req.params as Record<string, string>;
  const postId = Number(params.postId);
  const commentId = Number(params.commentId);

  // <R12-1> 잘못된 게시글 및 댓글 ID 차단
  if (
    !/^[1-9]\d*$/.test(params.postId) ||
    !/^[1-9]\d*$/.test(params.commentId) ||
    !Number.isSafeInteger(postId) ||
    !Number.isSafeInteger(commentId)
  ) {
    return res.sendStatus(400);
  }

  // <R12-1> 해당 게시글에 속한 댓글의 작성자 조회
  const [rows]: any = await pool.execute(
    "SELECT user_id FROM comments WHERE id=? AND post_id=?",
    [commentId, postId]
  );

  // <R12-1> 존재하지 않는 댓글 차단
  if (!rows.length) {
    return res.sendStatus(404);
  }

  // <R12-1> 작성자 또는 관리자만 댓글 삭제 허용
  // 다른 사용자의 댓글 무단 삭제를 방지
  if (
    Number(rows[0].user_id) !== Number(actor.id) &&
    actor.role !== "ADMIN"
  ) {
    return res.sendStatus(403);
  }

  // <R12-1> 권한 검사 후 댓글 삭제
  // SQL Injection 방지를 위해 바인딩 사용
  await pool.execute(
    "DELETE FROM comments WHERE id=? AND post_id=?",
    [commentId, postId]
  );

  res.json({message: "deleted"});
});
