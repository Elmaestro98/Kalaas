import Image from "next/image";

type StudentAvatarProps = {
  id: string;
  prenom: string;
  nom: string;
  hasPhoto: boolean;
  className: string;
  initialsClassName: string;
};

export default function StudentAvatar({
  id,
  prenom,
  nom,
  hasPhoto,
  className,
  initialsClassName,
}: StudentAvatarProps) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-900 ${className}`}
      aria-hidden="true"
    >
      <span className={`font-semibold text-gold-500 ${initialsClassName}`}>
        {`${prenom[0] ?? ""}${nom[0] ?? ""}`.toUpperCase()}
      </span>
      {hasPhoto && (
        <Image
          src={`/students/${encodeURIComponent(id)}/photo`}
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
