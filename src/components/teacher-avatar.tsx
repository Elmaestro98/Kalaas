import Image from "next/image";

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
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-900 ${className}`}
      aria-hidden="true"
    >
      {!hasPhoto && (
        <span className={`font-semibold text-gold-500 ${initialsClassName}`}>
          {`${prenom[0] ?? ""}${nom[0] ?? ""}`.toUpperCase()}
        </span>
      )}
      {hasPhoto && (
        <Image
          src={photoSrc ?? `/teachers/${encodeURIComponent(id)}/photo`}
          alt=""
          fill
          unoptimized
          loading="lazy"
          decoding="async"
          sizes="56px"
          className="object-cover"
        />
      )}
    </span>
  );
}
