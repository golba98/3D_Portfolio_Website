/** Third-party artwork and fonts the site uses, for System Info → Credits & Legal. */
export interface Credit {
  name: string;
  /** What it's used for, and who made it. */
  detail: string;
  licence: string;
  url: string;
}

const ADWAITA = 'https://gitlab.gnome.org/GNOME/adwaita-icon-theme';
const ADWAITA_LICENCE = 'LGPL-3.0 or CC-BY-SA-3.0 US';

export const iconCredits: readonly Credit[] = [
  {
    name: 'Adwaita symbolic icons',
    detail: 'Top bar, Quick Settings and app glyphs on the desktop. The GNOME Project',
    licence: ADWAITA_LICENCE,
    url: ADWAITA,
  },
  {
    name: 'Adwaita file icons',
    detail: 'Folders and documents in Files. The GNOME Project',
    licence: ADWAITA_LICENCE,
    url: ADWAITA,
  },
  {
    name: 'GNOME Contacts icon',
    detail: 'About. The GNOME Design Team',
    licence: 'CC-BY-SA-4.0',
    url: 'https://gitlab.gnome.org/GNOME/gnome-contacts',
  },
  {
    name: 'GNOME Builder icon',
    detail: 'Projects. The GNOME Design Team',
    licence: 'CC-BY-SA-3.0',
    url: 'https://gitlab.gnome.org/GNOME/gnome-builder',
  },
  {
    name: 'kitty icon',
    detail: 'Terminal. Kovid Goyal',
    licence: 'GPL-3.0',
    url: 'https://github.com/kovidgoyal/kitty',
  },
  {
    name: 'GNOME Files icon',
    detail: 'Files. The GNOME Design Team',
    licence: 'CC0-1.0',
    url: 'https://gitlab.gnome.org/GNOME/nautilus',
  },
  {
    name: 'GNOME Settings icon',
    detail: 'System Info. The GNOME Design Team',
    licence: 'CC-BY-SA-3.0',
    url: 'https://gitlab.gnome.org/GNOME/gnome-control-center',
  },
  {
    name: 'Geary icon',
    detail: 'Contact. The GNOME Design Team',
    licence: 'CC-BY-SA-3.0',
    url: 'https://gitlab.gnome.org/GNOME/geary',
  },
];

export const fontCredits: readonly Credit[] = [
  {
    name: 'Inter',
    detail: 'Interface text. Rasmus Andersson',
    licence: 'SIL Open Font License 1.1',
    url: 'https://github.com/rsms/inter',
  },
  {
    name: 'JetBrains Mono',
    detail: 'Terminal and code. JetBrains',
    licence: 'SIL Open Font License 1.1',
    url: 'https://github.com/JetBrains/JetBrainsMono',
  },
  {
    name: 'Caveat',
    detail: 'Handwriting in the 3D room. The Caveat Project Authors',
    licence: 'SIL Open Font License 1.1',
    url: 'https://github.com/googlefonts/caveat',
  },
];

export const legalNote =
  'This desktop is a portfolio recreation of GNOME on Fedora Linux. GNOME and Fedora are trademarks of their owners, and this site isn’t affiliated with either.';
