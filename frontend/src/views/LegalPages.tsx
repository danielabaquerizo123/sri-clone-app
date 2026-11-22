import { useEffect } from 'react';
import './LegalPages.css';
import { privacy, terms } from './legalContent';

export type LegalPageKind = 'privacy' | 'terms';

export function LegalFooter() {
  return <footer className="legal-footer"><nav aria-label="Información legal"><a href="/politica-de-privacidad">Política de privacidad</a><span aria-hidden="true">·</span><a href="/terminos-y-condiciones">Términos y condiciones</a></nav></footer>;
}

export default function LegalPage({ kind }: { kind: LegalPageKind }) {
  const title = kind === 'privacy' ? 'Política de privacidad' : 'Términos y condiciones';
  useEffect(() => { const previous = document.title; document.title = `${title} | TRIBUTACIÓN En línea`; return () => { document.title = previous; }; }, [title]);
  return <div className="legal-page">
    <a className="legal-skip" href="#contenido-legal">Ir al contenido</a>
    <header className="legal-header"><a className="legal-brand" href="/" aria-label="TRIBUTACIÓN En línea, volver al inicio"><strong>TRIBUTACIÓN</strong><span>En línea</span></a><a href="/">Volver al inicio</a></header>
    <main id="contenido-legal" className="legal-content">
      <p className="legal-eyebrow">Información del servicio</p><h1>{title}</h1>
      <p className="legal-intro">Información sobre {kind === 'privacy' ? 'el uso de datos personales en' : 'el alcance y las condiciones de uso de'} TRIBUTACIÓN En línea.</p>
      <aside className="legal-notice" aria-label="Estado del documento"><strong>Borrador pendiente de confirmación</strong><p>Este documento provisional describe funcionalidades verificadas y señala información pendiente de validación. La identidad de quienes prestan el servicio y tratan los datos, las prácticas operativas y las condiciones aplicables deben completarse y aprobarse antes de presentar el texto como definitivo.</p></aside>
      {(kind === 'privacy' ? privacy : terms).map((section, index) => <section className="legal-section" key={section.title} aria-labelledby={`seccion-${index}`}><h2 id={`seccion-${index}`}>{index + 1}. {section.title}</h2><p>{section.text}</p><p className="legal-pending"><strong>Por confirmar:</strong> {section.pending}</p></section>)}
      {kind === 'privacy' && <p className="legal-reference">Referencia: <a href="https://www.spdp.gob.ec/docs/proteccion-de-datos-personales/general/normativa/" target="_blank" rel="noopener noreferrer">normativa de protección de datos personales en Ecuador (SPDP)</a>. Esta referencia no implica certificación ni aprobación de la plataforma.</p>}
    </main><LegalFooter />
  </div>;
}
