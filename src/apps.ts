// The apps of the Dock. Their content arrives in later steps (Terminal and Files in tramo 3).
export interface AppInfo { id: string; title: string; icon: string; after?: 'sep' }

export const APPS: AppInfo[] = [
  { id: 'terminal', title: 'Terminal', icon: 'i-term' },
  { id: 'files', title: 'Files', icon: 'i-files' },
  { id: 'notes', title: 'Notes', icon: 'i-notes' },
  { id: 'guard', title: 'Kage Guard', icon: 'i-guard' },
  { id: 'city', title: 'Compose City', icon: 'i-city' },
  { id: 'browser', title: 'Browser', icon: 'i-browser' },
  { id: 'monitor', title: 'Activity Monitor', icon: 'i-monitor' },
  { id: 'music', title: 'Music', icon: 'i-music', after: 'sep' },
  { id: 'settings', title: 'Settings', icon: 'i-settings' },
  { id: 'about', title: 'About', icon: 'i-about' },
];

export const appInfo = (id: string) => APPS.find((a) => a.id === id) ?? APPS[0];
