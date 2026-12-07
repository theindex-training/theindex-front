import { InAppBrowser, InstallMethod } from './install-platform';

/** The guide's steps for each way of installing, as translation keys (`install.guide.steps.*`). */
export const GUIDE_STEPS: Record<InstallMethod, readonly string[]> = {
  PROMPT: [],
  IOS_SHARE: ['s1', 's2', 's3'],
  IOS_MENU: ['s1', 's2', 's3', 's4'],
  IOS_BROWSER: ['s1', 's2', 's3'],
  IN_APP: ['s1', 's2', 's3'],
  ANDROID_MENU: ['s1', 's2', 's3'],
  MAC_SAFARI: ['s1', 's2', 's3'],
  DESKTOP_MENU: ['s1', 's2', 's3'],
  UNSUPPORTED: [],
};

export function guideStepKeys(method: InstallMethod): string[] {
  return GUIDE_STEPS[method].map(
    (step) => `install.guide.steps.${method}.${step}`,
  );
}

/** The app's name in "You opened the link in Instagram", or the generic words. */
export function inAppNameKey(app: InAppBrowser | null): string {
  return `install.guide.inApp.apps.${app ?? 'OTHER'}`;
}
