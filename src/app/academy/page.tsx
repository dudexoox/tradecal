import Link from "next/link";
import { AcademyLessonToggle } from "@/components/academy-lesson-toggle";
import { Icon } from "@/components/icons";
import { Empty, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ACADEMY_COURSES, LEVEL_LABEL, courseProgress, findCourse, findLesson } from "@/lib/academy";
import { getAcademyProgress } from "@/app/academy-actions";

export const dynamic = "force-dynamic";

type Search = { course?: string; lesson?: string };

export default async function AcademyPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const userId = await requireUser();
  const completed = await getAcademyProgress(userId);

  const course = findCourse(sp.course);
  const lesson = course ? findLesson(course, sp.lesson) : null;

  /* ------------------------------ a single lesson ------------------------------ */
  if (course && lesson) {
    const index = course.lessons.findIndex((entry) => entry.key === lesson.key);
    const previous = index > 0 ? course.lessons[index - 1] : null;
    const next = index < course.lessons.length - 1 ? course.lessons[index + 1] : null;
    const progress = courseProgress(course, completed);

    return (
      <>
        <div className="mb-5">
          <Link
            href={`/academy?course=${course.key}`}
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-brand"
          >
            <Icon name="arrow" size={13} className="rotate-180" />
            {course.title}
          </Link>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
          <article>
            <p className="section-eyebrow">
              Lesson {index + 1} of {course.lessons.length}
            </p>
            <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.9px]">{lesson.title}</h1>
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{lesson.summary}</p>

            <div className="mt-6 space-y-4">
              {lesson.body.map((paragraph, i) => (
                <p key={i} className="text-[13px] leading-[1.85] text-fg/90">
                  {paragraph}
                </p>
              ))}
            </div>

            <section className="card mt-7 p-5">
              <h2 className="text-xs font-semibold">Do this differently</h2>
              <ul className="mt-3 space-y-2">
                {lesson.takeaways.map((takeaway) => (
                  <li key={takeaway} className="flex gap-2.5">
                    <Icon name="checkCircle" size={14} className="mt-0.5 shrink-0 text-up" />
                    <span className="text-xs leading-relaxed text-fg/90">{takeaway}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {previous ? (
                <Link href={`/academy?course=${course.key}&lesson=${previous.key}`} className="btn-ghost">
                  <Icon name="arrow" size={14} className="rotate-180" />
                  {previous.title}
                </Link>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                <AcademyLessonToggle
                  courseKey={course.key}
                  lessonKey={lesson.key}
                  done={completed.has(lesson.key)}
                  label="Mark as done"
                />
                {next ? (
                  <Link href={`/academy?course=${course.key}&lesson=${next.key}`} className="btn-primary">
                    {next.title}
                    <Icon name="arrow" size={14} />
                  </Link>
                ) : (
                  <Link href={`/academy?course=${course.key}`} className="btn-primary">
                    Back to the course
                    <Icon name="arrow" size={14} />
                  </Link>
                )}
              </div>
            </div>
          </article>

          <aside className="card overflow-hidden xl:sticky xl:top-6">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <span className="text-xs font-semibold">{course.title}</span>
              <span className="num text-[10px] text-muted">
                {progress.done}/{progress.total}
              </span>
            </div>
            <ul className="divide-y divide-line">
              {course.lessons.map((entry, i) => {
                const isDone = completed.has(entry.key);
                const isCurrent = entry.key === lesson.key;
                return (
                  <li key={entry.key} className="flex items-start gap-2 px-4 py-3">
                    <Link
                      href={`/academy?course=${course.key}&lesson=${entry.key}`}
                      className={`flex min-w-0 flex-1 items-start gap-2.5 transition-colors ${
                        isCurrent ? "bg-brand/6" : "hover:bg-panel-2"
                      }`}
                    >
                      <span
                        className={`num mt-0.5 text-[10px] font-semibold ${
                          isDone ? "text-up" : isCurrent ? "text-brand" : "text-dim"
                        }`}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[11px] leading-snug ${isCurrent ? "font-semibold text-brand" : "font-medium"}`}>
                          {entry.title}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-dim">{entry.minutes} min</span>
                      </span>
                    </Link>
                    <AcademyLessonToggle courseKey={course.key} lessonKey={entry.key} done={isDone} />
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-line px-4 py-3">
              <div className="mb-2 flex items-center justify-between text-[10px]">
                <span className="text-muted">Progress</span>
                <span className="num font-medium text-fg">{progress.pct}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div className="h-full rounded-full bg-brand" style={{ width: `${progress.pct}%` }} />
              </div>
            </div>
          </aside>
        </div>
      </>
    );
  }

  /* -------------------------------- one course -------------------------------- */
  if (course) {
    const progress = courseProgress(course, completed);
    return (
      <>
        <div className="mb-5">
          <Link href="/academy" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-brand">
            <Icon name="arrow" size={13} className="rotate-180" />
            All courses
          </Link>
        </div>

        <PageTitle
          title={course.title}
          subtitle={course.tagline}
          action={
            <Link href={`/academy?course=${course.key}&lesson=${course.lessons[0].key}`} className="btn-primary">
              <Icon name="play" size={15} />
              {progress.done > 0 ? "Continue" : "Start the course"}
            </Link>
          }
        />

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <h2 className="text-xs font-semibold">Lessons</h2>
            <span className="num text-[10px] text-muted">
              {progress.done}/{progress.total} done
            </span>
          </div>
          <ul className="divide-y divide-line">
            {course.lessons.map((entry, i) => {
              const isDone = completed.has(entry.key);
              return (
                <li key={entry.key} className="flex items-center gap-3 px-5 py-3.5">
                  <span className={`num w-6 shrink-0 text-[10px] font-semibold ${isDone ? "text-up" : "text-dim"}`}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <Link href={`/academy?course=${course.key}&lesson=${entry.key}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-medium hover:text-brand">{entry.title}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-muted">{entry.summary}</span>
                  </Link>
                  <span className="num hidden shrink-0 text-[10px] text-dim sm:block">{entry.minutes} min</span>
                  <AcademyLessonToggle courseKey={course.key} lessonKey={entry.key} done={isDone} />
                </li>
              );
            })}
          </ul>
          <div className="border-t border-line px-5 py-3.5">
            <div className="mb-2 flex items-center justify-between text-[10px]">
              <span className="text-muted">Progress</span>
              <span className="num font-medium text-fg">{progress.pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
              <div className="h-full rounded-full bg-brand" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        </section>
      </>
    );
  }

  /* -------------------------------- the library -------------------------------- */
  const totalLessons = ACADEMY_COURSES.reduce((sum, course) => sum + course.lessons.length, 0);
  const doneLessons = completed.size;

  return (
    <>
      <PageTitle
        title="Academy"
        subtitle="Short courses on the parts of trading that decide the outcome: the plan, the risk, the head and the execution."
        action={
          <span className="text-[11px] text-muted">
            {doneLessons} of {totalLessons} lessons done
          </span>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        {ACADEMY_COURSES.map((entry) => {
          const progress = courseProgress(entry, completed);
          return (
            <Link
              key={entry.key}
              href={`/academy?course=${entry.key}`}
              className="group card flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_6px_20px_#1c41630a]"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/7 text-brand">
                  <Icon name="academy" size={17} />
                </span>
                <span className="rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-[9px] text-muted">
                  {LEVEL_LABEL[entry.level]}
                </span>
              </div>
              <h3 className="mt-3.5 text-[15px] font-semibold tracking-[-0.3px] group-hover:text-brand">
                {entry.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{entry.tagline}</p>

              <ul className="mt-4 space-y-1.5">
                {entry.lessons.map((lesson) => {
                  const isDone = completed.has(lesson.key);
                  return (
                    <li key={lesson.key} className="flex items-center gap-2 text-[10px] text-muted">
                      <Icon
                        name={isDone ? "checkCircle" : "clock"}
                        size={11}
                        className={isDone ? "text-up" : "text-dim"}
                      />
                      <span className={isDone ? "line-through opacity-60" : ""}>{lesson.title}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-auto flex items-center gap-3 border-t border-line pt-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${progress.pct}%` }} />
                </div>
                <span className="num text-[10px] text-muted">
                  {progress.done}/{progress.total}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {ACADEMY_COURSES.length === 0 && (
        <Empty title="No courses yet" body="Courses will appear here as they are written." />
      )}
    </>
  );
}
