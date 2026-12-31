import type { Bot, Context } from 'grammy';
import {
  chatTotals,
  dailySeries,
  leaderboard,
  rosterCoverage,
  trackingSince,
  type LeaderRow,
} from '../db/queries.js';
import { displayName, richDoc, richTable, sparkline } from '../format.js';
import { humanSince } from '../time.js';
import { t, type Dict } from '../i18n/index.js';
import { parseRange, rangeDays } from './range.js';
import { requireGroup } from './guards.js';

function leaderboardTable(rows: LeaderRow[], days: number | null, limit: number, d: Dict): string {
  return richTable({
    head: [d.table.num, d.table.who, d.table.msgs, days ? d.table.perDay : d.table.days],
    align: ['right', 'left', 'right', 'right'],
    rows: rows.slice(0, limit).map((row, i) => [
      String(i + 1),
      displayName(row),
      String(row.msgs),
      days ? (row.msgs / days).toFixed(1) : String(row.active_days),
    ]),
  });
}

export function registerStatsCommands(bot: Bot<Context>): void {
  bot.command('stats', async (ctx) => {
    const chatId = await requireGroup(ctx);
    if (chatId === null) return;

    const d = t(chatId);
    const range = parseRange(ctx.match, d);
    const totals = chatTotals(chatId, range.sinceDay);

    if (totals.msgs === 0) {
      await ctx.reply(d.stats.empty(range.label, humanSince(trackingSince(chatId), d.ago)));
      return;
    }

    const rows = leaderboard(chatId, range.sinceDay);
    const series = dailySeries(chatId, rangeDays(range, 21), null);
    const avgLen = totals.chars ? Math.round(totals.chars / totals.msgs) : 0;
    const roster = rosterCoverage(chatId);

    const body = [
      d.stats.title(range.label),
      d.stats.summary(totals.msgs, totals.posters) +
        (avgLen ? d.stats.avgChars(avgLen) : '') +
        `<br>${d.stats.daily(series.length)}: <code>${sparkline(series)}</code>`,
      leaderboardTable(rows, range.days, 10, d),
    ];

    if (rows.length > 10) body.push(d.stats.andMore(rows.length - 10, ctx.match || 'week'));
    body.push(
      d.stats.tracking(
        roster.tracked,
        roster.confirmed,
        humanSince(trackingSince(chatId), d.ago),
      ),
    );

    await ctx.replyWithRichMessage({ html: richDoc(body) });
  });

  bot.command('top', async (ctx) => {
    const chatId = await requireGroup(ctx);
    if (chatId === null) return;

    const d = t(chatId);
    const range = parseRange(ctx.match, d);
    const rows = leaderboard(chatId, range.sinceDay);

    if (rows.length === 0) {
      await ctx.reply(d.stats.topEmpty(range.label));
      return;
    }

    await ctx.replyWithRichMessage({
      html: richDoc([d.stats.topTitle(range.label), leaderboardTable(rows, range.days, 25, d)]),
    });
  });
}
