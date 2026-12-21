// 개인정보 안내 — 무엇을 왜 저장하고 언제 지우는지. 저장하는 게 바뀌면(lib/schema.ts, lib/kakao.ts) 여기도 고쳐요
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "개인정보 안내 · 메리 트리스마스" };

export default function PrivacyPage() {
  const contact = process.env.CONTACT; // (선택) 문의 받을 주소
  return (
    <main className="center">
      <article className="card doc">
        <h1>개인정보 안내</h1>
        <p className="sub">메리 트리스마스가 저장하는 정보예요</p>

        <h2>저장하는 것</h2>
        <ul>
          <li><b>가입할 때:</b> 아이디, 닉네임, 비밀번호. 비밀번호는 원래 글자를 알 수 없게 바꿔서 저장해요.</li>
          <li><b>카카오로 로그인하면:</b> 카카오 회원번호를 저장해요. 닉네임은 동의한 경우에만 받아서 가입 칸을 채우는 데 써요. 전화번호, 이메일, 친구 목록은 받지 않아요.</li>
          <li><b>쓰면서 생기는 것:</b> 트리 꾸미기, 편지(쓴 사람 이름, 내용, 쓴 때, 로그인했다면 아이디), 친구 목록, 말랑이 미션 기록.</li>
        </ul>

        <h2>어디에 쓰나요</h2>
        <p>로그인하고, 트리와 편지를 보여 주고, 말랑이 미션을 세는 데만 써요. 광고에 쓰거나 다른 곳에 팔지 않아요.</p>

        <h2>누가 볼 수 있나요</h2>
        <ul>
          <li>트리 주소를 아는 사람은 트리, 닉네임, 편지를 쓴 사람 이름을 볼 수 있어요. 쓴 사람 이름은 꾸미기의 설정에서 숨길 수 있어요.</li>
          <li>편지 내용은 크리스마스부터 트리 주인에게만 보여요.</li>
        </ul>

        <h2>어디에 보관하나요</h2>
        <p>사이트는 Vercel, 데이터는 Neon 데이터베이스에 보관해요. 두 회사의 서버는 해외에 있을 수 있어요. 접속할 때 생기는 기록(IP 주소 등)은 Vercel에 잠시 남고, 너무 많은 요청을 막을 때도 IP 주소를 잠깐 써요.</p>

        <h2>언제 지우나요</h2>
        <ul>
          <li>탈퇴하면 계정, 트리, 받은 편지, 친구 목록, 말랑이 기록, 카카오 연결을 바로 지워요. <Link href="/account">내 계정</Link> 맨 아래에서 할 수 있어요.</li>
          <li>친구 트리에 달아 준 편지는 그 트리 주인의 것이라 남아 있어요. 지우고 싶으면 트리 주인에게 부탁해 주세요.</li>
        </ul>

        <h2>내 기기에 저장하는 것</h2>
        <p>로그인을 기억하는 쿠키와, 최근에 본 트리, 말랑이 설정, 쓰다 만 편지와 꾸미기를 브라우저에 저장해요.</p>

        {contact && <><h2>문의</h2><p>{contact}</p></>}
        <p className="foot"><Link href="/">← 처음으로</Link></p>
      </article>
    </main>
  );
}
