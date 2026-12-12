import type { ReactNode } from 'react';
import { desktopHash } from '../../app/desktopRoute';
import { codexa } from '../../data/model';
import { Icon } from '../../components/icons/Icon';
import { useClipboard } from '../../hooks/useClipboard';
import type { Project } from '../../types/content';
import { ActionRow } from '../../components/adw/ActionRow';
import { Button, LinkButton } from '../../components/adw/Button';
import { useToast } from '../../components/adw/toastContext';
import { Symbolic } from '../../components/icons/Symbolic';
import ui from '../../components/adw/adw.module.css';
import { ProjectMark } from './ProjectCatalog';
import { CategoryIcon, SoftwareMark } from './SoftwareMark';
import sw from './Software.module.css';
import { ModelSection } from './ModelSection';
import { UbumeScreen } from './UbumeScreen';
import styles from './Projects.module.css';

interface ProjectDetailProps {
  project: Project;
  compact: boolean;
  /** GNOME Software's app page, on the desktop; the phone keeps its own. */
  software?: boolean;
}

interface ContextTile {
  lozenge: ReactNode;
  title: string;
  description: string;
}

/** GNOME Software's context tiles, from what the project data says. */
function contextTiles(project: Project): ContextTile[] {
  const tiles: ContextTile[] = [
    { lozenge: <CategoryIcon category={project.category} />, title: project.category, description: 'Category' },
    {
      lozenge: project.technologies.length,
      title: 'Technologies',
      description: project.technologies.slice(0, 3).join(' · '),
    },
    project.github
      ? { lozenge: <Symbolic name="folder-open" />, title: 'Public source', description: 'Code on GitHub' }
      : { lozenge: <Symbolic name="system-lock-screen" />, title: 'Private source', description: 'Not on GitHub' },
  ];
  if (project.npm) tiles.push({ lozenge: 'npm', title: `v${project.npm.version}`, description: project.npm.name });
  else if (project.demo)
    tiles.push({ lozenge: <Symbolic name="web-browser" />, title: 'Live demo', description: 'Runs in the browser' });
  return tiles;
}

export function ProjectDetail({ project, compact, software = false }: ProjectDetailProps) {
  const { copied, copy, feedback } = useClipboard();
  const share = useClipboard();
  const toast = useToast();
  const downloadable = project.featured?.evidenceUrl.startsWith('/');
  const url = new URL(desktopHash('projects', project.id), location.href).href;

  // In a desktop window the result is a toast; the phone shows it inline.
  const copyLink = (): void => {
    void share.copy(url).then((result) => result && toast?.(result === 'Copied' ? 'Link copied' : result));
  };
  const copyInstall = (): void => {
    void copy(project.npm?.install ?? '').then(
      (result) => result && toast?.(result === 'Copied' ? 'Copied to clipboard' : result),
    );
  };

  const linkField = share.failed && (
    <input
      className={software ? sw.linkField : undefined}
      aria-label="Project link"
      readOnly
      value={url}
      onFocus={(e) => e.currentTarget.select()}
    />
  );

  const figure = project.image && (
    <figure className={software ? sw.screenshots : ui.figure}>
      <img
        src={project.image.src}
        alt={project.image.alt}
        width={project.image.width}
        height={project.image.height}
        loading="lazy"
        decoding="async"
        style={{ maxWidth: project.image.width, display: 'block', marginInline: 'auto' }}
        onError={(event) => {
          event.currentTarget.closest('figure')!.hidden = true;
        }}
      />
      <figcaption>
        {project.image.caption}{' '}
        <a className={ui.link} href={project.image.src} target="_blank" rel="noreferrer">
          View full size ↗
        </a>
      </figcaption>
    </figure>
  );

  return (
    <article className={`${ui.page} ${software ? sw.details : ui.narrow}`} aria-labelledby={`project-${project.id}`}>
      {software ? (
        <>
          <header className={sw.appHeader} data-compact={compact}>
            <SoftwareMark category={project.category} size={compact ? 96 : 128} />
            <div className={sw.appTitle}>
              <h2 tabIndex={-1} id={`project-${project.id}`} className={sw.appName}>
                {project.title}
              </h2>
              <p className={sw.appDeveloper}>{project.role}</p>
            </div>
            <div className={sw.appActions}>
              {project.github && (
                <LinkButton variant="suggested" pill href={project.github}>
                  Explore the code <Symbolic name="external-link" />
                </LinkButton>
              )}
              <Button pill onClick={copyLink}>
                Copy project link
              </Button>
            </div>
          </header>
          {!toast && <span role="status">{share.feedback}</span>}
          {linkField}
          {figure}
          <p className={sw.summary}>{project.summary}</p>
          <ul className={sw.context} aria-label="Details">
            {contextTiles(project).map((tile) => (
              <li key={tile.title} className={sw.contextTile}>
                <span className={sw.lozenge} aria-hidden="true">
                  {tile.lozenge}
                </span>
                <strong>{tile.title}</strong>
                <span className={sw.contextDescription}>{tile.description}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <header className={styles.detailHeader}>
            {!project.featured && <ProjectMark category={project.category} />}
            <p className={ui.eyebrow}>{project.category}</p>
            <h2 tabIndex={-1} id={`project-${project.id}`} className={ui.h1}>
              {project.title}
            </h2>
            <p className={`${styles.meta} ${ui.muted}`}>{project.role}</p>
          </header>

          <p className={styles.detailSummary}>{project.summary}</p>
          <div className={styles.detailActions}>
            {project.github && (
              <a
                className={`${ui.button} ${ui.primary} ${styles.sourceAction}`}
                href={project.github}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="github" size={18} /> Explore the code <Icon name="external" size={14} />
              </a>
            )}
            <button className={ui.button} onClick={copyLink}>
              <Icon name="copy" size={16} />
              Copy project link
            </button>
          </div>
          <span role="status">{share.feedback}</span>
          {linkField}
          {figure}
        </>
      )}
      {project.featured && (
        <section className={ui.section}>
          <h3 className={ui.groupTitle}>My contribution</h3>
          <p className={ui.prose}>{project.featured.contribution}</p>
        </section>
      )}
      <section className={ui.section} aria-labelledby={`features-${project.id}`}>
        <h3 id={`features-${project.id}`} className={ui.groupTitle}>
          What you can do
        </h3>
        <ul className={styles.highlights}>
          {project.highlights.map((highlight) => (
            <li key={highlight}>
              <Icon name="check" size={18} />
              <span>{highlight}</span>
            </li>
          ))}
        </ul>
      </section>

      {project.startupScreen && (
        <UbumeScreen
          screen={compact ? project.startupScreen.compact : project.startupScreen.full}
          compact={compact}
          caption={project.startupScreen.caption}
        />
      )}

      <section className={ui.section} aria-labelledby={`how-${project.id}`}>
        <h3 id={`how-${project.id}`} className={ui.groupTitle}>
          Under the hood
        </h3>
        <p className={`${ui.card} ${ui.prose}`}>{project.proof}</p>
      </section>

      {project.featured && (
        <section className={ui.section}>
          <h3 className={ui.groupTitle}>Result</h3>
          <p className={ui.prose}>{project.featured.outcome}</p>
          <a
            className={ui.link}
            href={project.featured.evidenceUrl}
            download={downloadable || undefined}
            target={downloadable ? undefined : '_blank'}
            rel="noreferrer"
          >
            {project.featured.evidenceLabel}
            {downloadable ? ' ↓' : ' ↗'}
          </a>
        </section>
      )}
      <section className={ui.section} aria-labelledby={`stack-${project.id}`}>
        <h3 id={`stack-${project.id}`} className={ui.groupTitle}>
          Technologies
        </h3>
        <ul className={`${ui.chips} ${ui.card}`}>
          {project.technologies.map((tech) => (
            <li key={tech} className={ui.chip}>
              {tech}
            </li>
          ))}
        </ul>
      </section>

      {project.npm && (
        <section className={ui.section} aria-labelledby={`npm-${project.id}`}>
          <h3 id={`npm-${project.id}`} className={ui.groupTitle}>
            Install
          </h3>
          <ul className={ui.list}>
            <ActionRow
              title={<code className={styles.install}>{project.npm.install}</code>}
              subtitle={
                <>
                  {project.npm.name} v{project.npm.version} on the{' '}
                  <a className={ui.link} href={project.npm.url} target="_blank" rel="noreferrer">
                    npm registry
                  </a>
                </>
              }
              suffix={
                <button
                  type="button"
                  className={`${ui.button} ${ui.flat}`}
                  onClick={copyInstall}
                  aria-label="Copy install command"
                  title="Copy"
                >
                  <Icon name={copied ? 'check' : 'copy'} size={16} strokeWidth={2} />
                  {!toast && (
                    <span className={styles.copyFeedback} aria-live="polite">
                      {feedback}
                    </span>
                  )}
                </button>
              }
            />
          </ul>
        </section>
      )}

      {(project.github || project.demo) && (
        <section className={ui.section} aria-label="Links">
          <ul className={ui.list}>
            {project.github && (
              <ActionRow
                icon="github"
                title="View Source"
                subtitle={project.github.replace(/^https:\/\//, '')}
                href={project.github}
              />
            )}
            {project.demo && (
              <ActionRow
                icon="external"
                title={`Open ${project.title}`}
                subtitle={project.demo.replace(/^https:\/\//, '')}
                href={project.demo}
              />
            )}
          </ul>
        </section>
      )}

      {project.id === codexa.projectId && <ModelSection />}
      {project.note && (
        <aside className={styles.projectNote} aria-label="Project context">
          <h3 className={ui.groupTitle}>Scope & context</h3>
          <p className={ui.prose}>{project.note}</p>
        </aside>
      )}
    </article>
  );
}
