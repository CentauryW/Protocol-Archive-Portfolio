import {useTranslation} from 'react-i18next';
import type {Citation, Release} from './evidenceSchema';
import type {lore} from './data';
import {localized} from './i18n';
export const time = (ms: number, precision = false) => {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') +
    (precision && ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : '');
};
export function useLabels() {
  const { t, i18n } = useTranslation();
  const label = (key: string, options?: Record<string, string | number>) => t('detail.' + key, options ?? {});
  const arc = (key: string) => t('arc.' + key);
  const names = new Intl.DisplayNames(i18n.language, {type:'language'});
  const language = (code: string) => { try { return names.of(code) ?? code; } catch { return code; } };
  const title = (work: NonNullable<ReturnType<typeof lore.works.get>>) =>
    localized(work.title, i18n.language, work.originalLanguage ?? undefined);
  const edition = (release: Release) => [
    release.title && localized(release.title, i18n.language), arc(release.editionKind),
    release.region, release.platform, release.pageLanguage && language(release.pageLanguage),
  ].filter(Boolean).join(' · ');
  function locator(c: Citation) {
    const l = c.locator;
    switch (l.kind) {
      case 'videoRange': case 'audioRange': return time(l.startMs, true) + '–' + time(l.endMs, true);
      case 'mediaPoint': return label('pausedSample') + ' · ' + [l.atMs, ...l.additionalSamplePointsMs ?? []].map(ms=>time(ms,true)).join(', ');
      case 'articleSection': case 'webMetadata': return l.section + (l.observation ?
        ' · ' + label('observedLines', {start:l.observation.first, end:l.observation.last, date:l.observation.reviewedAt}) : '');
      case 'articlePassage': return l.section + ' · ' + label('paragraphs', {start:l.firstParagraph, end:l.lastParagraph});
      case 'comicPage': return label('comicPage', {page:l.page}) + (l.panel ? ' · ' + label('comicPanel', {panel:l.panel}) : '');
      case 'gameItem': return [l.patchVersion,l.location,l.itemType,l.entry,l.passage].filter(Boolean).join(' · ');
      case 'discussion': case 'redditReply': return [l.threadId,l.replyId,l.parentId].filter(Boolean).join(' / ');
      case 'discordMessage': return [l.serverId,l.channelId,l.messageId].join(' / ');
      case 'wikiNote': return [l.page,l.revision,l.section,l.note].filter(Boolean).join(' · ');
      case 'socialPost': return [l.platform,l.postId,l.parentId].filter(Boolean).join(' · ');
      case 'unlocated': return l.reason;
    }
  }
  return {label, arc, language, title, edition, locator, lang:i18n.language};
}
