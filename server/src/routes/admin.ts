import { Router } from "express";
import { pool } from "../db/pool.js";

export const adminRouter = Router();

// <R12-4> 모든 관리자 API에 공통 권한 검사 적용
adminRouter.use((req, res, next) => {
  // <R12-3> 로그인 세션 확인
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  // <R12-3> URL 대신 서버 세션의 역할을 사용
  // 요청 role 조작을 통한 관리자 권한 위조 방지
  const role = req.session.user.role;

  // <R12-4> 일반 사용자의 관리자 기능 접근 차단
  if (role !== "ADMIN") {
    return res.sendStatus(403);
  }

  next();
});

adminRouter.get("/users", async (req, res) => {
  // <R12-5> 회원 목록에서 비밀번호 해시 제외
  // 민감한 비밀번호 정보의 외부 노출 방지
  const [rows] = await pool.query(
    "SELECT id,email,name,role FROM users"
  );
  return res.json(rows);
});

adminRouter.post("/users/:id/role", async (req, res) => {
  const {role} = req.body;

  // <R12-4> 사용자 ID와 변경할 역할 검증
  const rawId = req.params.id;
  const userId = Number(rawId);

  if (
    !/^[1-9]\d*$/.test(rawId) ||
    !Number.isSafeInteger(userId) ||
    !["USER", "ADMIN"].includes(role)
  ) {
    return res.sendStatus(400);
  }

  // <R12-4> SQL 바인딩으로 역할 변경 시 SQL Injection 방지
  await pool.execute(
    "UPDATE users SET role=? WHERE id=?",
    [role, userId]
  );

  res.json({message:"role changed"});
});