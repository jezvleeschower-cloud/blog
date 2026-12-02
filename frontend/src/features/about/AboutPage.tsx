import { Seo } from "../../components/Seo";
import { SocialLinks } from "../../components/SocialLinks";
import { Empty, ErrorState, Loading, Skeleton } from "../../components/States";
import { useSite } from "../site/useSite";

export function AboutPage() {
  const { data, isPending, isError, error, refetch } = useSite();

  if (isPending)
    return (
      <Loading label="Cargando perfil">
        <Skeleton lines={6} />
      </Loading>
    );
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;

  const { about, social } = data;
  const name = about.display_name || data.site.title;
  const hasContent = about.bio || about.headline || about.skills.length > 0;

  return (
    <>
      <Seo title="Sobre mí" description={about.headline || about.bio.slice(0, 160)} image={about.photo?.url} />
      <section className="about">
        {about.photo && (
          <img className="about-photo" src={about.photo.url} alt={about.photo.alt_text || `Foto de ${name}`} />
        )}
        <div>
          <h1>{name}</h1>
          {about.headline && <p className="lead">{about.headline}</p>}
          {about.location && <p className="meta">📍 {about.location}</p>}
        </div>
      </section>

      {!hasContent && <Empty title="El perfil todavía no tiene contenido" />}

      {about.bio && (
        <section className="section">
          <h2>Biografía</h2>
          <p className="pre-line">{about.bio}</p>
        </section>
      )}

      {about.skills.length > 0 && (
        <section className="section">
          <h2>Habilidades</h2>
          <ul className="tech">
            {about.skills.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <h2>Contacto</h2>
        <SocialLinks social={social} email={about.contact_email} />
        {!about.contact_email && !Object.values(social).some(Boolean) && <p>Sin datos de contacto todavía.</p>}
      </section>
    </>
  );
}
