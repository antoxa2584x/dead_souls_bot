import type { Bot, Context } from 'grammy';
import { activePlayers, getUser } from '../db/queries.js';
import {
  TIER_ICON,
  TIER_SCORE,
  TOTAL_SCORE,
  evaluate,
  syncUnlocks,
  type AchievementProgress,
  type Scorecard,
} from '../achievements/index.js';
import {
  bar,
  details,
  displayName,
  escapeHtml,
  heading,
  list,
  richDoc,
  richTable,
} from '../format.js';
import { t, type Dict } from '../i18n/index.js';
import { resolveTarget } from './range.js';
import { requireGroup } from './guards.js';

/** Scoring every member is a handful of queries each, so bound the hall. */
const HALL_SIZE = 15;
const HALL_CANDIDATES = 40;

function label(p: AchievementProgress, d: Dict): { name: string; desc: string } {
  const entry = d.ach.list[p.def.id];
  if (p.def.secret && !p.unlocked) {
    return { name: d.ach.ui.secretName, desc: d.ach.ui.secretDesc };
  }
  return entry ?? { name: p.def.id, desc: '' };
}

/** Unlocks shown before the rest folds away into a collapsed block. */
const UNLOCKED_SHOWN = 12;

function unlockedLine(p: AchievementProgress, d: Dict): string {
  const { name } = label(p, d);
  return `${TIER_ICON[p.def.tier]} <b>${escapeHtml(name)}</b> · ${TIER_SCORE[p.def.tier]}`;
}

function progressLine(p: AchievementProgress, d: Dict): string {
  const { name, desc } = label(p, d);
  const pct = Math.round(p.ratio * 100);
  return (
    `${TIER_ICON[p.def.tier]} <b>${escapeHtml(name)}</b> · ${TIER_SCORE[p.def.tier]}<br>` +
    `<i>${escapeHtml(desc)}</i><br>` +
    `<code>${bar(p.value, p.target, 10)}</code> ${p.value}/${p.target} · ${pct}%`
  );
}

function panel(name: string, card: Scorecard, d: Dict): string[] {
  const total = card.progress.length;
  const pct = Math.round((card.unlocked.length / total) * 100);

  return [
    heading(d.ach.ui.header(name, card.level)),
    richTable({
      align: ['left', 'right'],
      rows: [
        [d.ach.ui.scoreLabel, `${card.score} / ${TOTAL_SCORE}`],
        [
          d.ach.ui.levelLabel,
          card.atMaxLevel
            ? d.ach.ui.maxLevel
            : `${bar(card.scoreIntoLevel, card.scoreForNextLevel, 8)} ${card.scoreIntoLevel} / ${card.scoreForNextLevel}`,
        ],
        [d.ach.ui.unlockedLabel, `${card.unlocked.length} / ${total} (${pct}%)`],
      ],
    }),
    d.ach.ui.tally(card.counts.bronze, card.counts.silver, card.counts.gold, card.counts.platinum),
  ];
}

export function registerAchievementCommands(bot: Bot<Context>): void {
  bot.command(['achievements', 'ach', 'trophies'], async (ctx) => {
    const chatId = await requireGroup(ctx);
    if (chatId === null) return;

    const d = t(chatId);
    const target = resolveTarget(ctx);
    if ('error' in target) {
      await ctx.reply(target.error);
      return;
    }

    const card = evaluate(chatId, target.person.user_id);
    // Viewing your own card backfills any unlocks earned before announcements
    // were on, so the list never disagrees with what has actually been reached.
    syncUnlocks(chatId, target.person.user_id, card);

    const name = escapeHtml(displayName(target.person));
    const body = panel(name, card, d);

    if (card.unlocked.length === 0 && card.score === 0) {
      body.push(d.ach.ui.nothingYet);
      await ctx.replyWithRichMessage({ html: richDoc(body) });
      return;
    }

    if (card.unlocked.length > 0) {
      const sorted = card.unlocked
        .slice()
        .sort((a, b) => TIER_SCORE[b.def.tier] - TIER_SCORE[a.def.tier])
        .map((p) => unlockedLine(p, d));
      const rest = sorted.slice(UNLOCKED_SHOWN);
      body.push(heading(d.ach.ui.unlockedSection, 4), list(sorted.slice(0, UNLOCKED_SHOWN)));
      if (rest.length > 0) body.push(details(d.ach.ui.andMore(rest.length), list(rest)));
    }

    const next = card.locked
      .filter((p) => p.def.id !== 'completionist')
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 3);
    if (next.length > 0) {
      body.push(heading(d.ach.ui.nextSection, 4), list(next.map((p) => progressLine(p, d))));
    }

    await ctx.replyWithRichMessage({ html: richDoc(body) });
  });

  bot.command(['hall', 'halloffame'], async (ctx) => {
    const chatId = await requireGroup(ctx);
    if (chatId === null) return;

    const d = t(chatId);
    const players = activePlayers(chatId, HALL_CANDIDATES);
    if (players.length === 0) {
      await ctx.reply(d.ach.ui.hallEmpty);
      return;
    }

    const scored = players
      .map((userId) => {
        const card = evaluate(chatId, userId);
        return { userId, card };
      })
      .filter((row) => row.card.score > 0)
      .sort((a, b) => b.card.score - a.card.score)
      .slice(0, HALL_SIZE);

    if (scored.length === 0) {
      await ctx.reply(d.ach.ui.hallEmpty);
      return;
    }

    const table = richTable({
      head: d.ach.ui.hallHead,
      align: ['right', 'left', 'right', 'right'],
      rows: scored.map((row, i) => [
        String(i + 1),
        displayName(getUser(row.userId) ?? { user_id: row.userId }),
        String(row.card.level),
        String(row.card.score),
      ]),
    });

    await ctx.replyWithRichMessage({ html: richDoc([heading(d.ach.ui.hallTitle), table]) });
  });
}
