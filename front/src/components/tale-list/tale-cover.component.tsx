"use client";

import Image from "next/image";
import { useState } from "react";

type TaleCoverProps = {
  name: string;
  imageSrc?: string;
  bucketImage?: string;
};

export default function TaleCover({ name, imageSrc, bucketImage }: TaleCoverProps) {
  const [unavailable, setUnavailable] = useState(false);
  const src = imageSrc ?? bucketImage;

  if (!src || unavailable) {
    return (
      <div className="flex h-full items-center justify-center bg-greenSecondary text-greenPrimary text-center p-6">
        <span className="text-3xl font-semibold">{name}</span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      unoptimized={!imageSrc}
      alt={name}
      fill
      className="object-cover"
      priority
      sizes="(max-width: 480px) 50vw, 30vw"
      onError={() => setUnavailable(true)}
    />
  );
}
