"use client";

import Image from "next/image";
import { useState } from "react";

type TeacherAvatarProps = {
  id: string;
  prenom: string;
  nom: string;
  hasPhoto: boolean;
  className: string;
  initialsClassName: string;
  photoSrc?: string;
};

export default function TeacherAvatar({
  id,
  prenom,
  nom,
  hasPhoto,
  className,
  initialsClassName,
  photoSrc,
}: TeacherAvatarProps) {
  const source = photoSrc ?? `/teachers/${encodeURIComponent(id)}/photo`;
  const [sourceEnEchec, setSourceEnEchec] = useState<string | null>(null);
  const photoChargeable = hasPhoto && sourceEnEchec !== source;

  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-900 ${className}`}
      aria-hidden="true"
    >
      {!photoChargeable && (
        <span className={`font-semibold text-gold-500 ${initialsClassName}`}>
          {`${prenom[0] ?? ""}${nom[0] ?? ""}`.toUpperCase()}
        </span>
      )}
      {photoChargeable && (
        <Image
          src={source}
          alt=""
          fill
          unoptimized
          loading="lazy"
          decoding="async"
          sizes="56px"
          className="object-cover"
          onError={() => setSourceEnEchec(source)}
        />
      )}
    </span>
  );
}
