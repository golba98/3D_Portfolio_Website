import { earlierProjects } from '../../data/projects';
import { ActionRow } from '../../components/adw/ActionRow';
import ui from '../../components/adw/adw.module.css';

export function EarlierProjects() {
  return (
    <section className={`${ui.page} ${ui.narrow}`} aria-labelledby="earlier-heading">
      <h2 tabIndex={-1} id="earlier-heading" className={ui.groupTitle}>
        Earlier Projects
      </h2>
      <ul className={ui.list}>
        {earlierProjects.map((project) => (
          <ActionRow key={project.title} title={project.title} subtitle={project.description} href={project.github} />
        ))}
      </ul>
    </section>
  );
}
