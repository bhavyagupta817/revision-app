"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

const CATEGORIES = [
  "Indian Geography",
  "Tech Concept",
  "DSA",
  "English Word",
  "Random",
];

const REVIEW_STAGES = [
  {
    key: "1d",
    label: "1-Day",
    dateField: "review_1d_date",
    doneField: "is_1d_done",
    badgeClass: "bg-amber-100 text-amber-800 ring-amber-200",
  },
  {
    key: "1w",
    label: "1-Week",
    dateField: "review_1w_date",
    doneField: "is_1w_done",
    badgeClass: "bg-blue-100 text-blue-800 ring-blue-200",
  },
  {
    key: "1m",
    label: "1-Month",
    dateField: "review_1m_date",
    doneField: "is_1m_done",
    badgeClass: "bg-violet-100 text-violet-800 ring-violet-200",
  },
];

const CATEGORY_CLASSES = {
  "Indian Geography": "bg-orange-100 text-orange-800",
  "Tech Concept": "bg-sky-100 text-sky-800",
  DSA: "bg-emerald-100 text-emerald-800",
  "English Word": "bg-pink-100 text-pink-800",
  Random: "bg-zinc-200 text-zinc-700",
};

const inputClassName =
  "mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30";

/** Local YYYY-MM-DD string (avoids UTC off-by-one from toISOString). */
function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getToday() {
  return formatLocalDate(new Date());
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

function formatDueDate(value) {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function Home() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [keyPoints, setKeyPoints] = useState("");

  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [markingKey, setMarkingKey] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [activeTab, setActiveTab] = useState("due");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Query only — callers decide how to apply the result to state.
  // Fetch every topic, newest first; the Due Today list is derived from it.
  const fetchTopics = useCallback(async () => {
    return supabase
      .from("study_topics")
      .select("*")
      .order("created_at", { ascending: false });
  }, []);

  async function refreshTopics() {
    setLoading(true);
    setError("");
    const { data, error: fetchError } = await fetchTopics();
    if (fetchError) {
      setError(`Could not load topics: ${fetchError.message}`);
      setSuccess("");
      setTopics([]);
    } else {
      setTopics(data ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    fetchTopics().then(({ data, error: fetchError }) => {
      if (cancelled) return;
      if (fetchError) {
        setError(`Could not load topics: ${fetchError.message}`);
        setTopics([]);
      } else {
        setTopics(data ?? []);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTopics]);

  async function handleAddTopic(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim()) {
      setError("Please enter a title for the topic.");
      return;
    }

    setSubmitting(true);
    const { error: insertError } = await supabase.from("study_topics").insert({
      title: title.trim(),
      category,
      key_points: keyPoints.trim(),
    });
    setSubmitting(false);

    if (insertError) {
      setError(`Could not add topic: ${insertError.message}`);
      return;
    }

    setTitle("");
    setKeyPoints("");
    setSuccess(`"${title.trim()}" added. It will surface here on its revision dates.`);
    refreshTopics();
  }

  async function handleMarkRevised(topic, stage) {
    setError("");
    setSuccess("");
    setMarkingKey(`${topic.id}-${stage.key}`);

    const { error: updateError } = await supabase
      .from("study_topics")
      .update({ [stage.doneField]: true })
      .eq("id", topic.id);

    setMarkingKey(null);

    if (updateError) {
      setError(`Could not mark as revised: ${updateError.message}`);
      return;
    }

    // Keep the topic in the full list (All Notes); the derived Due Today
    // list drops it automatically once no due stages remain.
    setTopics((previous) =>
      previous.map((item) =>
        item.id === topic.id ? { ...item, [stage.doneField]: true } : item
      )
    );
    setSuccess(`"${topic.title}" — ${stage.label} revision done.`);
  }

  async function handleDeleteTopic(topic) {
    if (!window.confirm(`Delete "${topic.title}"? This cannot be undone.`)) {
      return;
    }

    setError("");
    setSuccess("");
    setDeletingId(topic.id);

    const { error: deleteError } = await supabase
      .from("study_topics")
      .delete()
      .eq("id", topic.id);

    setDeletingId(null);

    if (deleteError) {
      setError(`Could not delete topic: ${deleteError.message}`);
      return;
    }

    setTopics((previous) => previous.filter((item) => item.id !== topic.id));
    setSuccess(`"${topic.title}" deleted.`);
  }

  function toggleExpanded(topicId) {
    setExpanded((previous) => ({
      ...previous,
      [topicId]: !previous[topicId],
    }));
  }

  const dueTopics = useMemo(
    () => topics.filter((topic) => getDueStages(topic, getToday()).length > 0),
    [topics]
  );

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return topics.filter((topic) => {
      const matchesCategory =
        categoryFilter === "All" || topic.category === categoryFilter;
      const matchesSearch =
        !query ||
        topic.title?.toLowerCase().includes(query) ||
        topic.key_points?.toLowerCase().includes(query);
      return matchesCategory && Boolean(matchesSearch);
    });
  }, [topics, searchQuery, categoryFilter]);

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
        <header className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Spaced Repetition Study Tracker
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 sm:text-base">
            Add a topic once — it will come back for revision after 1 day,
            1 week, and 1 month.
          </p>
        </header>

        {/* Tab switcher */}
        <nav
          aria-label="Study views"
          className="mb-6 flex rounded-full bg-zinc-200/70 p-1"
        >
          <button
            type="button"
            aria-pressed={activeTab === "due"}
            onClick={() => setActiveTab("due")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "due"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Due Today
            {!loading && dueTopics.length > 0 && (
              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">
                {dueTopics.length}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "all"}
            onClick={() => setActiveTab("all")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "all"
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            All Notes
            {!loading && topics.length > 0 && (
              <span className="rounded-full bg-zinc-500/15 px-2 py-0.5 text-xs font-semibold text-zinc-600">
                {topics.length}
              </span>
            )}
          </button>
        </nav>

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
          >
            {error}
          </p>
        )}
        {success && (
          <p
            role="status"
            className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700 ring-1 ring-green-200"
          >
            {success}
          </p>
        )}

        {/* Add Topic */}
        <section className="mb-8 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">Add Topic</h2>
          <form onSubmit={handleAddTopic} className="space-y-4">
            <div>
              <label htmlFor="title" className="text-sm font-medium">
                Title
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Rivers of India, Binary Search, Ubiquitous"
                required
                className={inputClassName}
              />
            </div>

            <div>
              <label htmlFor="category" className="text-sm font-medium">
                Category
              </label>
              <select
                id="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={inputClassName}
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="key-points" className="text-sm font-medium">
                Key Points
              </label>
              <textarea
                id="key-points"
                value={keyPoints}
                onChange={(event) => setKeyPoints(event.target.value)}
                placeholder="Write the points you want to revise later — one per line works best."
                rows={5}
                className={`${inputClassName} resize-y`}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 px-5 py-3 text-base font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {submitting ? "Adding…" : "Add Topic"}
            </button>
          </form>
        </section>

        {/* Due Today */}
        {activeTab === "due" && (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Due Today</h2>
            {!loading && dueTopics.length > 0 && (
              <span className="text-sm text-zinc-500">
                {dueTopics.length} {dueTopics.length === 1 ? "topic" : "topics"} due
              </span>
            )}
          </div>

          {loading ? (
            <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">
              Loading due topics…
            </p>
          ) : dueTopics.length === 0 ? (
            <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">
              Nothing due right now. Add a topic above and it will appear here
              on its revision dates.
            </p>
          ) : (
            <ul className="space-y-3">
              {dueTopics.map((topic) => {
                const dueStages = getDueStages(topic, getToday());
                const isExpanded = Boolean(expanded[topic.id]);

                return (
                  <li
                    key={topic.id}
                    className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="min-w-0 flex-1 text-base font-semibold break-words">
                        {topic.title}
                      </h3>
                      {topic.category && (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                            CATEGORY_CLASSES[topic.category] ??
                            CATEGORY_CLASSES.Random
                          }`}
                        >
                          {topic.category}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-2">
                      {dueStages.map((stage) => (
                        <div
                          key={stage.key}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${stage.badgeClass}`}
                          >
                            {stage.label} Revision · Due{" "}
                            {formatDueDate(topic[stage.dateField])}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMarkRevised(topic, stage)}
                            disabled={markingKey === `${topic.id}-${stage.key}`}
                            className="rounded-lg bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {markingKey === `${topic.id}-${stage.key}`
                              ? "Marking…"
                              : "Mark Revised"}
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpanded(topic.id)}
                      className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-500"
                    >
                      {isExpanded ? "Hide key points ↑" : "View key points ↓"}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 rounded-xl bg-zinc-50 p-3.5 text-sm leading-relaxed whitespace-pre-wrap break-words text-zinc-800 ring-1 ring-zinc-200">
                        {topic.key_points?.trim()
                          ? topic.key_points
                          : "No key points added for this topic."}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        )}

        {/* All Notes */}
        {activeTab === "all" && (
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">All Notes</h2>
              {!loading && topics.length > 0 && (
                <span className="text-sm text-zinc-500">
                  {filteredNotes.length === topics.length
                    ? `${topics.length} ${topics.length === 1 ? "note" : "notes"}`
                    : `${filteredNotes.length} of ${topics.length} notes`}
                </span>
              )}
            </div>

            <div className="mb-4 space-y-3 sm:flex sm:space-y-0 sm:gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="search-notes" className="sr-only">
                  Search notes
                </label>
                <input
                  id="search-notes"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search title or key points…"
                  disabled={loading}
                  className={inputClassName}
                />
              </div>
              <div className="shrink-0 sm:w-52">
                <label htmlFor="category-filter" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="category-filter"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  disabled={loading}
                  className={inputClassName}
                >
                  <option value="All">All Categories</option>
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">
                Loading notes…
              </p>
            ) : topics.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">
                No notes yet. Add a topic above and it will show up here.
              </p>
            ) : filteredNotes.length === 0 ? (
              <div className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">
                <p>No notes match your search or filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("All");
                  }}
                  className="mt-3 font-medium text-indigo-600 hover:text-indigo-500"
                >
                  Clear search &amp; filters
                </button>
              </div>
            ) : (
              <ul className="space-y-3">
                {filteredNotes.map((topic) => {
                  const isExpanded = Boolean(expanded[topic.id]);

                  return (
                    <li
                      key={topic.id}
                      className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="min-w-0 flex-1 text-base font-semibold break-words">
                          {topic.title}
                        </h3>
                        {topic.category && (
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                              CATEGORY_CLASSES[topic.category] ??
                              CATEGORY_CLASSES.Random
                            }`}
                          >
                            {topic.category}
                          </span>
                        )}
                      </div>

                      {topic.created_at && (
                        <p className="mt-1 text-xs text-zinc-500">
                          Added {formatDueDate(topic.created_at)}
                        </p>
                      )}

                      <div className="mt-3 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpanded(topic.id)}
                          className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
                        >
                          {isExpanded
                            ? "Hide key points ↑"
                            : "View key points ↓"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTopic(topic)}
                          disabled={deletingId === topic.id}
                          className="rounded-lg px-3 py-2 text-sm font-medium text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {deletingId === topic.id ? "Deleting…" : "Delete"}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-2 rounded-xl bg-zinc-50 p-3.5 text-sm leading-relaxed whitespace-pre-wrap break-words text-zinc-800 ring-1 ring-zinc-200">
                          {topic.key_points?.trim()
                            ? topic.key_points
                            : "No key points added for this topic."}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
