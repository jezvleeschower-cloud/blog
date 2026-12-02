import type { PublicAbout } from "../lib/types";

const LABELS: Record<string, string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  x: "X",
  instagram: "Instagram",
  youtube: "YouTube",
  website: "Sitio web",
};

/** Solo enlaces http(s): una URL "javascript:" guardada en Ajustes nunca llega al href. */
const isHttp = (u: string) => /^https?:\/\//i.test(u);

export function SocialLinks({ social, email }: { social: PublicAbout["social"]; email?: string | null }) {
  const links = Object.entries(social).filter((e): e is [string, string] => !!e[1] && isHttp(e[1]));
  if (!links.length && !email) return null;
  return (
    <ul className="social">
      {links.map(([k, url]) => (
        <li key={k}>
          <a href={url} target="_blank" rel="noopener noreferrer me">
            {LABELS[k] ?? k}
          </a>
        </li>
      ))}
      {email && (
        <li>
          <a href={`mailto:${email}`}>Correo</a>
        </li>
      )}
    </ul>
  );
}
