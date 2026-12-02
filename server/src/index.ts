
import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import "dotenv/config";

import { authRouter } from "./routes/auth.js";
import { postRouter } from "./routes/posts.js";
import { commentRouter } from "./routes/comments.js";
import { adminRouter } from "./routes/admin.js";
import { fileRouter } from "./routes/files.js";

const app = express();

app.use(express.json());
app.use(express.urlencoded({extended: true}));
app.use(cookieParser());

// [11-4 보안 수정] 요청 본문 전체를 로그에 출력하지 않는다.
// 비밀번호, 개인정보 등 민감한 입력값이 터미널에 노출되는 것을 방지한다.
// [R13-7] 요청 로그에서 쿼리 문자열을 제외하여 민감정보 노출을 방지한다.
//[11-4] 기존 주석 그대로 유지 / 기존 로그 미들웨어 유지 / req.url → req.path 한 줄만 변경
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});


 // [R13-9] 세션 시크릿은 환경변수에서만 가져온다.
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error("SESSION_SECRET 환경변수가 설정되지 않았습니다.");
}

// [R13-3] 세션 쿠키의 보안 속성을 설정한다.
app.use(session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: true,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax"
  }
}));



 // [R13-5] POST, PUT, DELETE 요청의 CSRF 토큰을 검증한다.
app.use((req, res, next) => {
  if (["POST", "PUT", "DELETE"].includes(req.method)) {
    const sessionToken = (req.session as any).csrfToken;
    const requestToken = req.get("X-CSRF-Token");

    if (
      typeof sessionToken !== "string" ||
      typeof requestToken !== "string" ||
      sessionToken !== requestToken
    ) {
      return res.status(403).json({
        message: "Invalid CSRF token"
      });
    }
  }

  next();
});

  // [R13-8] 헬스 체크 응답에 서비스 상태 정보만 반환한다.
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

app.use("/api/auth", authRouter);
app.use("/api/posts/:postId/comments", commentRouter);
app.use("/api/posts", postRouter);
app.use("/api/admin", adminRouter);
app.use("/api/files", fileRouter);


// [R13-6] 공통 오류 처리 시 서버 내부 오류 세부정보를 응답에 노출하지 않는다.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
// [R13-7] 오류 객체 대신 일반적인 오류 메시지만 로그에 기록한다.
  console.error("[ERROR] 서버 내부 오류가 발생했습니다.");

  res.status(500).json({
    message: "서버 내부 오류가 발생했습니다."
  });
});


app.listen(Number(process.env.PORT ?? 3001), () => {
  console.log(`server started: http://localhost:${process.env.PORT ?? 3001}`);
});
