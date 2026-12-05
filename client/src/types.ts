export type User = {
  id: number;
  email: string;
  name: string;
  role: string;
};

export type Post = {
  id: number;
  user_id: number;
  title: string;
  content: string;
  created_at: string;
  authorName: string;
};

export type Attachment = {
  id: number;
  original_name: string;
  stored_name: string;
  size: number;
};

export type PostDetail = Post & {
  attachments: Attachment[];
};

export type Comment = {
  id: number;
  user_id: number;
  content: string;
  created_at: string;
  authorName: string;
};

// <R12-5> 관리자 회원 정보에서 비밀번호 해시 제거
// 서버 응답과 프론트엔드 자료형을 일치시킴
export type AdminUser = User;