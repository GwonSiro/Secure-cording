import mysql from "mysql2/promise";
import "dotenv/config";

// [R13-9] DB 비밀번호는 환경변수에서만 가져오며, 누락 시 실행을 중단한다.
const dbPassword = process.env.DB_PASSWORD;

if (!dbPassword) {
  throw new Error("DB_PASSWORD 환경변수가 설정되지 않았습니다.");
}

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: dbPassword,
  database: process.env.DB_NAME ?? "secure_board",
  connectionLimit: 10
});
