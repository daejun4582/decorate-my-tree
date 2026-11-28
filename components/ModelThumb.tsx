"use client";
// KayKit 모델의 작은 미리보기 그림
import { useEffect, useState } from "react";
import { modelThumb } from "@/lib/assets";

export default function ModelThumb({ file, alt }: { file: string; alt: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    modelThumb(file).then((u) => alive && setSrc(u));
    return () => { alive = false; };
  }, [file]);
  return src ? <img src={src} alt={alt} width={56} height={56} /> : <span className="thumb-loading" aria-label={alt} />;
}
