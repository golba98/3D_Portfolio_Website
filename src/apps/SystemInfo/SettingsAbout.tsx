import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { interests } from '../../data/background';
import { fontCredits, iconCredits, legalNote, type Credit } from '../../data/credits';
import { hardware, knownHardware } from '../../data/hardware';
import { siteInfo } from '../../data/site';
import { ActionRow } from '../../components/adw/ActionRow';
import { HeaderBar, HeaderButton } from '../../components/adw/HeaderBar';
import { PreferencesGroup } from '../../components/adw/PreferencesGroup';
import { ToolbarView } from '../../components/adw/ToolbarView';
import { TRANSITION } from '../../config/motion';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import ui from '../../components/adw/adw.module.css';
import styles from './SystemInfo.module.css';

type Page = 'about' | 'details' | 'credits';

const TITLES: Record<Page, string> = { about: 'System Info', details: 'System Details', credits: 'Credits & Legal' };
const PC_INTEREST = interests.find((interest) => interest.startsWith('PC building'));
/** How far a page slides in, as AdwNavigationView pushes and pops. */
const SLIDE = 40;

/** GNOME Settings → System → About: the machine, with System Details and Credits & Legal pages. */
export function SettingsAbout() {
  const [page, setPage] = useState<Page>('about');
  const opener = useRef<Page | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  // Focus follows the navigation: Back on a pushed page, the row that opened it after popping.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const buttons = [...el.querySelectorAll<HTMLElement>('button')];
    if (page !== 'about') buttons.find((button) => button.getAttribute('aria-label') === 'Back')?.focus();
    else if (opener.current) {
      const title = TITLES[opener.current];
      buttons.find((button) => button.textContent?.startsWith(title))?.focus();
      opener.current = null;
    }
  }, [page]);

  const push = (next: Page): void => setPage(next);
  const pop = (): void => {
    opener.current = page;
    setPage('about');
  };
  const offset = reducedMotion ? 0 : page === 'about' ? -SLIDE : SLIDE;

  return (
    <div ref={root} className={styles.settings}>
      <ToolbarView
        top={
          <HeaderBar
            title={TITLES[page]}
            start={page !== 'about' && <HeaderButton icon="back" label="Back" onClick={pop} />}
          />
        }
      >
        <motion.div
          key={page}
          className={`${ui.page} ${ui.narrow}`}
          initial={{ opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          transition={TRANSITION.slide}
        >
          {page === 'about' && <AboutPage onOpen={push} />}
          {page === 'details' && <DetailsPage />}
          {page === 'credits' && <CreditsPage />}
        </motion.div>
      </ToolbarView>
    </div>
  );
}

function AboutPage({ onOpen }: { onOpen: (page: Page) => void }) {
  return (
    <>
      <div className={styles.logo}>
        {/* An abstract machine mark where Settings shows the distribution's logo. */}
        <div className={styles.mark} aria-hidden="true">
          <span />
        </div>
      </div>
      <PreferencesGroup>
        <ActionRow title="Device Name" suffix={<span className={styles.value}>{hardware.hostname}</span>} />
        {hardware.os.value && (
          <ActionRow title="Operating System" suffix={<span className={styles.value}>{hardware.os.value}</span>} />
        )}
      </PreferencesGroup>
      <PreferencesGroup>
        <ActionRow title={TITLES.details} onActivate={() => onOpen('details')} />
        <ActionRow title={TITLES.credits} onActivate={() => onOpen('credits')} />
      </PreferencesGroup>
    </>
  );
}

function DetailsPage() {
  const specs = [{ label: 'Device Name', value: hardware.hostname }, ...knownHardware()];
  return (
    <>
      <section className={ui.section} aria-labelledby="sys-hardware">
        <h2 id="sys-hardware" className={ui.groupTitle}>
          Hardware
        </h2>
        <dl className={ui.list}>
          {specs.map((spec) => (
            <div key={spec.label} className={ui.property}>
              <dt>{spec.label}</dt>
              <dd>{spec.value}</dd>
            </div>
          ))}
        </dl>
        {PC_INTEREST && (
          <p className={`${ui.small} ${ui.muted} ${styles.note}`}>
            {PC_INTEREST} is on my CV — the 3D desk on the landing page is my own setup.
          </p>
        )}
      </section>

      <section className={ui.section} aria-labelledby="sys-site">
        <h2 id="sys-site" className={ui.groupTitle}>
          This Website
        </h2>
        <dl className={ui.list}>
          <div className={ui.property}>
            <dt>Built With</dt>
            <dd>{siteInfo.stack.join(', ')}</dd>
          </div>
          <div className={ui.property}>
            <dt>3D Model</dt>
            <dd>
              {siteInfo.model.description} {siteInfo.model.triangles} triangles.
            </dd>
          </div>
          <div className={ui.property}>
            <dt>Desktop</dt>
            <dd>{siteInfo.sourceNote}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}

const creditRows = (credits: readonly Credit[]) =>
  credits.map((credit) => (
    <ActionRow
      key={credit.name}
      title={credit.name}
      subtitle={`${credit.detail} · ${credit.licence}`}
      href={credit.url}
    />
  ));

function CreditsPage() {
  return (
    <>
      <PreferencesGroup title="Icons">{creditRows(iconCredits)}</PreferencesGroup>
      <PreferencesGroup title="Fonts">{creditRows(fontCredits)}</PreferencesGroup>
      <PreferencesGroup title="Legal" boxed={false}>
        <p className={`${ui.card} ${ui.prose}`}>{legalNote}</p>
      </PreferencesGroup>
    </>
  );
}
