import AuthForm from "@/components/AuthForm";
import { kakaoReady } from "@/lib/kakao";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ kakao?: string }> }) {
  return <AuthForm mode="signup" kakao={kakaoReady()} notice={(await searchParams).kakao} />;
}
