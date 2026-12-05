
import { Router } from "express";
import { pool } from "../db/pool.js";

export const commentRouter = Router({mergeParams: true});

commentRouter.get("/", async (req, res) => {
  const {postId} = req.params as Record<string, string>;
  const [rows] = await pool.query(
    `SELECT c.id, c.user_id, c.content, c.created_at, u.name AS authorName
     FROM comments c JOIN users u ON c.user_id=u.id
     WHERE c.post_id=${postId}
     ORDER BY c.id`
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
  const user = req.session.user as any;
  const {content} = req.body;

  await pool.query(
    `INSERT INTO comments(post_id, user_id, content)
     VALUES (${postId}, ${user?.id ?? 1}, '${content}')`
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
