// 운영자 화면 — ADMIN_USERS 에 적힌 아이디로 로그인한 사람만 열려요 (다른 사람에겐 없는 페이지처럼 보여요)
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUsername, isAdmin } from "@/lib/auth";
import AdminResetForm from "./AdminResetForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "운영자", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const me = await currentUsername();
  if (!isAdmin(me)) notFound();
  return (
    <main className="center">
      <AdminResetForm admin={me!} />
    </main>
  );
}
