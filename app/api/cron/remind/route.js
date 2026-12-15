import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// Always run on demand (daily cron) — never prerender/cache this GET at build.
export const dynamic = "force-dynamic";

const REVIEW_STAGES = [
  { key: "1d", label: "1-Day", dateField: "review_1d_date", doneField: "is_1d_done" },
  { key: "1w", label: "1-Week", dateField: "review_1w_date", doneField: "is_1w_done" },
  { key: "1m", label: "1-Month", dateField: "review_1m_date", doneField: "is_1m_done" },
];

/** Today's date (YYYY-MM-DD) in IST, since the cron fires at 8:00 AM IST. */
function getTodayIST() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Stages whose review date is today-or-past and not yet marked done. */
function getDueStages(topic, today) {
  return REVIEW_STAGES.filter((stage) => {
    const reviewDate = topic[stage.dateField];
    return (
      reviewDate &&
      String(reviewDate).slice(0, 10) <= today &&
      !topic[stage.doneField]
    );
  });
}

function formatReminderMessage(topics, today) {
  const lines = [
    `Revision reminder: ${topics.length} ${topics.length === 1 ? "topic" : "topics"} due today`,
    "",
  ];

  topics.forEach((topic, index) => {
    const title = topic.title?.trim() || "(Untitled)";
    const category = topic.category?.trim() || "Uncategorized";
    const stages = getDueStages(topic, today)
      .map((stage) => stage.label)
      .join(", ");
    lines.push(`${index + 1}. ${title} (${category})${stages ? ` — ${stages} revision` : ""}`);
  });

  return lines.join("\n");
}

export async function GET() {
  const today = getTodayIST();

  const { data, error } = await supabase
    .from("study_topics")
    .select("*")
    .or(
      `and(review_1d_date.lte.${today},is_1d_done.eq.false),` +
        `and(review_1w_date.lte.${today},is_1w_done.eq.false),` +
        `and(review_1m_date.lte.${today},is_1m_done.eq.false)`
    );

  if (error) {
    console.error("Cron reminder: failed to fetch due topics:", error.message);
    return NextResponse.json(
      { ok: false, error: `Could not fetch due topics: ${error.message}` },
      { status: 500 }
    );
  }

  const topics = data ?? [];

  if (topics.length === 0) {
    return NextResponse.json({
      ok: true,
      dueCount: 0,
      telegramSent: false,
      message: "No topics due today.",
      date: today,
    });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    console.error(
      "Cron reminder: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be configured."
    );
    return NextResponse.json(
      { ok: false, error: "Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID." },
      { status: 500 }
    );
  }

  let telegramResponse;
  try {
    telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: formatReminderMessage(topics, today),
        }),
      }
    );
  } catch (fetchError) {
    console.error("Cron reminder: could not reach Telegram:", fetchError.message);
    return NextResponse.json(
      { ok: false, error: "Could not reach Telegram." },
      { status: 502 }
    );
  }

  if (!telegramResponse.ok) {
    const details = await telegramResponse.text().catch(() => "");
    console.error(
      `Cron reminder: Telegram sendMessage failed (${telegramResponse.status}): ${details}`
    );
    return NextResponse.json(
      { ok: false, error: "Telegram sendMessage failed." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    dueCount: topics.length,
    telegramSent: true,
    date: today,
  });
}
