import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "UNRHYME STAY | Hospitality Intelligence",
  description:
    "서울 4개 지점, 150개 객실의 흐름을 읽는 숙박업 경영·운영 대시보드. 모든 수치는 합성데이터입니다.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
